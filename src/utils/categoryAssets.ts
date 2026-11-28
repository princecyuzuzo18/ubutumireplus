import heroCelebrationImg from '../assets/images/hero_celebration_rwanda_1795840269366.jpg';
import royalGoldImg from '../assets/images/template_royal_gold_1795840268600.jpg';
import corporateGalaImg from '../assets/images/template_corporate_gala_1795840270598.jpg';
import personalCelebrationImg from '../assets/images/cat_personal_celebration_1795842142271.jpg';
import religiousSpiritualImg from '../assets/images/cat_religious_spiritual_1795842141983.jpg';
import educationAcademicImg from '../assets/images/cat_education_academic_1795842142969.jpg';
import culturalTraditionalImg from '../assets/images/cat_cultural_traditional_1795842143318.jpg';
import sportsEntertainmentImg from '../assets/images/cat_sports_entertainment_1795842142928.jpg';
import communityCharityImg from '../assets/images/cat_community_charity_1795842143663.jpg';

const CATEGORY_IMAGE_BY_SLUG: Record<string, string> = {
  'weddings-marriage-ceremonies': royalGoldImg,
  'personal-celebrations': personalCelebrationImg,
  'religious-spiritual-events': religiousSpiritualImg,
  'business-professional-events': corporateGalaImg,
  'education-academic-events': educationAcademicImg,
  'cultural-traditional-events': culturalTraditionalImg,
  'sports-entertainment': sportsEntertainmentImg,
  'community-charity-events': communityCharityImg,
  'special-other-events': heroCelebrationImg,
};

export function resolveCategoryImage(slug: string, dbImageUrl?: string | null): string | null {
  if (CATEGORY_IMAGE_BY_SLUG[slug]) {
    return CATEGORY_IMAGE_BY_SLUG[slug];
  }
  if (dbImageUrl && !dbImageUrl.startsWith('/src/assets/')) {
    return dbImageUrl;
  }
  return null;
}
