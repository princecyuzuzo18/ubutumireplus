export interface CategoryFieldDef {
  key: string;
  labelEn: string;
  labelRw: string;
  placeholderEn: string;
  placeholderRw: string;
}

const CATEGORY_FIELD_MAP: Record<string, CategoryFieldDef[]> = {
  'weddings-marriage-ceremonies': [
    {
      key: 'coupleNames',
      labelEn: 'Bride & Groom / Couple Names',
      labelRw: 'Amazina y’Abageni',
      placeholderEn: 'e.g., Aline Uwimana & Thierry Mugisha',
      placeholderRw: 'Urugero: Aline Uwimana & Thierry Mugisha',
    },
    {
      key: 'brideFamily',
      labelEn: 'Bride’s Family',
      labelRw: 'Umuryango w’Umugeni',
      placeholderEn: 'e.g., Family of Habimana Jean',
      placeholderRw: 'Urugero: Umuryango wa Habimana Jean',
    },
    {
      key: 'groomFamily',
      labelEn: 'Groom’s Family',
      labelRw: 'Umuryango w’Umukwe',
      placeholderEn: 'e.g., Family of Niyonsenga Paul',
      placeholderRw: 'Urugero: Umuryango wa Niyonsenga Paul',
    },
  ],
  'personal-celebrations': [
    {
      key: 'honoreeName',
      labelEn: 'Guest of Honor / Celebrant',
      labelRw: 'Uwizihizwa',
      placeholderEn: 'e.g., Sandrine Keza',
      placeholderRw: 'Urugero: Sandrine Keza',
    },
    {
      key: 'milestoneLabel',
      labelEn: 'Milestone / Theme',
      labelRw: 'Isabukuru / Insanganyamatsiko',
      placeholderEn: 'e.g., 30th Birthday · Champagne & Navy',
      placeholderRw: 'Urugero: Imyaka 30 y’Amavuko',
    },
  ],
  'religious-spiritual-events': [
    {
      key: 'ministryOrParish',
      labelEn: 'Church, Parish, or Mosque',
      labelRw: 'Itorero, Paruwasi, cyangwa Umusigiti',
      placeholderEn: 'e.g., St. Michel Cathedral Parish',
      placeholderRw: 'Urugero: Paruwasi ya Saint Michel',
    },
    {
      key: 'scriptureOrTheme',
      labelEn: 'Spiritual Theme or Scripture',
      labelRw: 'Insanganyamatsiko / Ijambo ry’Imana',
      placeholderEn: 'e.g., Psalm 100 · Give Thanks',
      placeholderRw: 'Urugero: Zaburi 100 · Gushima Imana',
    },
  ],
  'business-professional-events': [
    {
      key: 'hostOrganization',
      labelEn: 'Host Company / Institution',
      labelRw: 'Ikigo Cyateguye Igikorwa',
      placeholderEn: 'e.g., Rwanda Innovation Alliance',
      placeholderRw: 'Urugero: Rwanda Innovation Alliance',
    },
    {
      key: 'keynoteSpeakers',
      labelEn: 'Keynote Speakers / Track Focus',
      labelRw: 'Abatumirwa Bakuru / Ingingo Nyamukuru',
      placeholderEn: 'e.g., Fintech, Regional Trade & AI',
      placeholderRw: 'Urugero: Ikoranabuhanga n’Ubucuruzi',
    },
  ],
  'education-academic-events': [
    {
      key: 'institutionName',
      labelEn: 'School or University Name',
      labelRw: 'Izina ry’Ishuri cyangwa Kaminuza',
      placeholderEn: 'e.g., University of Rwanda · Class of 2026',
      placeholderRw: 'Urugero: Kaminuza y’u Rwanda · 2026',
    },
    {
      key: 'degreeOrHonors',
      labelEn: 'Graduate / Academic Award',
      labelRw: 'Impamyabumenyi / Icyiciro',
      placeholderEn: 'e.g., B.Sc. Computer Science (First Class)',
      placeholderRw: 'Urugero: Icyiciro cya Kabiri cya Kaminuza',
    },
  ],
  'cultural-traditional-events': [
    {
      key: 'culturalTroupe',
      labelEn: 'Cultural Troupe / Host Community',
      labelRw: 'Itorero / Umuryango w’Umuco',
      placeholderEn: 'e.g., Itorero Inganzo Ngari',
      placeholderRw: 'Urugero: Itorero Inganzo Ngari',
    },
    {
      key: 'heritageTheme',
      labelEn: 'Cultural Tradition Highlighted',
      labelRw: 'Umuco Wihariye Wibutswa',
      placeholderEn: 'e.g., Umuganura Harvest & Intore Dance',
      placeholderRw: 'Urugero: Umuganura n’Imbyino Gakondo',
    },
  ],
  'sports-entertainment': [
    {
      key: 'featuredLineup',
      labelEn: 'Teams / Headline Performers',
      labelRw: 'Amakipe / Abahanzi Bakuru',
      placeholderEn: 'e.g., Kigali All-Stars & Live Band',
      placeholderRw: 'Urugero: Abahanzi n’Amakipe Yitabiriye',
    },
    {
      key: 'gateOpenTime',
      labelEn: 'Doors / Gates Open',
      labelRw: 'Igihe cyo Gufungura Imiryango',
      placeholderEn: 'e.g., Gates open 1 hour prior · VIP Entrance B',
      placeholderRw: 'Urugero: Imiryango ifungurwa mbere y’isaha imwe',
    },
  ],
  'community-charity-events': [
    {
      key: 'charityCause',
      labelEn: 'Beneficiary / Impact Cause',
      labelRw: 'Intego n’Abagenerwabikorwa',
      placeholderEn: 'e.g., Girls STEM Scholarship Fund',
      placeholderRw: 'Urugero: Gushyigikira Uburezi bw’Abana',
    },
    {
      key: 'partnerNgo',
      labelEn: 'Partner Organizations',
      labelRw: 'Abafatanyabikorwa',
      placeholderEn: 'e.g., Kigali Youth Foundation',
      placeholderRw: 'Urugero: Kigali Youth Foundation',
    },
  ],
  'memorial-remembrance-events': [
    {
      key: 'honoredName',
      labelEn: 'In Loving Memory Of',
      labelRw: 'Mu Cyubahiro cyo Kwibuka',
      placeholderEn: 'e.g., Late Mzee Emmanuel Rwagasana (1948–2025)',
      placeholderRw: 'Urugero: Nyakwigendera Emmanuel Rwagasana',
    },
    {
      key: 'tributeNote',
      labelEn: 'Short Tribute / Remembrance Note',
      labelRw: 'Ijambo ryo Kwibuka n’Ishusho Nziza',
      placeholderEn: 'e.g., Forever remembered for wisdom, service, and warmth.',
      placeholderRw: 'Urugero: Azahora yibukwa kubw’urukundo n’ubugwaneza bwe.',
    },
  ],
  'special-other-events': [
    {
      key: 'protocolLevel',
      labelEn: 'Protocol / Special Format',
      labelRw: 'Umuteguro n’Urwego rw’Ibirori',
      placeholderEn: 'e.g., Diplomatic Protocol · National or Formal Dress',
      placeholderRw: 'Urugero: Ibirori by’icyubahiro · Imyambarire yihariye',
    },
    {
      key: 'specialHighlight',
      labelEn: 'Featured Highlight',
      labelRw: 'Igikorwa Cyihariye',
      placeholderEn: 'e.g., Book signing, exhibition tour, or keynote toast',
      placeholderRw: 'Urugero: Kumurika igitabo cyangwa ubugeni',
    },
  ],
};

export function getCategorySpecificFields(categorySlug?: string | null): CategoryFieldDef[] {
  if (!categorySlug) return [];
  return (
    CATEGORY_FIELD_MAP[categorySlug] || [
      {
        key: 'specialHighlight',
        labelEn: 'Custom Category Highlight',
        labelRw: 'Igikorwa Cyihariye',
        placeholderEn: 'Optional category-specific note shown on the invitation',
        placeholderRw: 'Andi makuru yihariye agaragara ku butumire',
      },
    ]
  );
}
