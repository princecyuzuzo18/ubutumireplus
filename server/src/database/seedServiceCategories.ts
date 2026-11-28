export interface ServiceCategorySeed {
  slug: string;
  name_en: string;
  name_rw: string;
  description_en: string;
  description_rw: string;
  icon_name: string;
}

/** Exactly ten marketplace categories. No provider or review rows are seeded. */
export const SERVICE_CATEGORIES: ServiceCategorySeed[] = [
  {
    slug: 'venues-and-halls',
    name_en: 'Venues & Halls',
    name_rw: 'Aho Birori Byabera',
    description_en: 'Halls, gardens, tents and reception spaces.',
    description_rw: 'Inzu nini, ubusitani, amatenti n’ahakiriwe abashyitsi.',
    icon_name: 'Building2',
  },
  {
    slug: 'catering-and-bakery',
    name_en: 'Catering & Bakery',
    name_rw: 'Gutegura Ibiryo n’Ikeki',
    description_en: 'Meals, cakes, drinks and service staff.',
    description_rw: 'Ibiryo, ikeki, ibinyobwa n’ababikoresha.',
    icon_name: 'UtensilsCrossed',
  },
  {
    slug: 'photography',
    name_en: 'Photography',
    name_rw: 'Gufotora',
    description_en: 'Event photographers and portrait studios.',
    description_rw: 'Abafotora birori n’amashusho y’abantu.',
    icon_name: 'Camera',
  },
  {
    slug: 'videography',
    name_en: 'Videography',
    name_rw: 'Gufata Amashusho',
    description_en: 'Highlight films, livestreams and full coverage.',
    description_rw: 'Amashusho y’ibyaranze birori, kwerekana ku buryo butuye n’ubufata bwose.',
    icon_name: 'Video',
  },
  {
    slug: 'decoration-and-florals',
    name_en: 'Decoration & Florals',
    name_rw: 'Imiteguro n’Indabyo',
    description_en: 'Tablescapes, arches, flowers and lighting.',
    description_rw: 'Imiteguro y’ameza, inzira, indabyo n’amatara.',
    icon_name: 'Flower2',
  },
  {
    slug: 'music-and-dj',
    name_en: 'Music & DJ',
    name_rw: 'Umuziki na DJ',
    description_en: 'Live bands, DJs and sound systems.',
    description_rw: 'Amatsinda y’umuziki, abakina umuziki n’ibikoresho by’amajwi.',
    icon_name: 'Music',
  },
  {
    slug: 'masters-of-ceremony',
    name_en: 'Masters of Ceremony',
    name_rw: 'Abayobora Ibiganiro',
    description_en: 'Professional hosts and bilingual MCs.',
    description_rw: 'Abayobora ibiganiro babifite ubumenyi mu ndimi nyinshi.',
    icon_name: 'Mic2',
  },
  {
    slug: 'event-security',
    name_en: 'Event Security',
    name_rw: 'Umutekano w’Ibirori',
    description_en: 'Trained guards, crowd control and guest screening.',
    description_rw: 'Abarinzi batojwe, kugenzura abashyitsi n’umutekano w’abantu.',
    icon_name: 'ShieldCheck',
  },
  {
    slug: 'transport-and-logistics',
    name_en: 'Transport & Logistics',
    name_rw: 'Ubwikorezi n’Ibigo Byabwo',
    description_en: 'Guest transport, cars and equipment delivery.',
    description_rw: 'Kwakira abashyitsi, imodoka no kugeza ibikoresho.',
    icon_name: 'Bus',
  },
  {
    slug: 'gifts-and-favours',
    name_en: 'Gifts & Favours',
    name_rw: 'Impano n’Ibikoresho by’Abashyitsi',
    description_en: 'Personalised favours, gift boxes and keepsakes.',
    description_rw: 'Impano zandikishijwe, agasanduku n’iby’abashyitsi bifata.',
    icon_name: 'Gift',
  },
];
