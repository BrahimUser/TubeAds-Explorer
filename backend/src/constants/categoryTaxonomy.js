// Taxonomy mirror of frontend src/services/categories.js — keep in sync.
export const CATEGORIES = [
  { id: 'agriculture', label: 'Agriculture' },
  { id: 'real-estate', label: 'Real Estate' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'fashion', label: 'Fashion' },
  { id: 'home', label: 'Home' },
  { id: 'kids-baby', label: 'Kids & Baby' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'services', label: 'Services' },
  { id: 'rugs', label: 'Rugs' },
  { id: 'other', label: 'Others' },
];

/** @deprecated use CATEGORIES */
export const CATEGORY_LABELS = CATEGORIES.map((c) => c.label);

export function categoryLabelById(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId;
}

export function categoryIdFromLabel(label) {
  return CATEGORIES.find((c) => c.label === label)?.id ?? null;
}

/** Default Avito.ma search keywords per category (French, Morocco). */
export const DEFAULT_AVITO_KEYWORDS = {
  agriculture: 'agriculture tracteur',
  'real-estate': 'immobilier appartement',
  vehicles: 'voiture occasion',
  electronics: 'téléphone smartphone',
  fashion: 'vêtement mode',
  home: 'meuble maison',
  'kids-baby': 'bébé enfant',
  jobs: 'emploi travail',
  services: 'service',
  rugs: 'tapis',
  other: 'divers',
};

export const DEFAULT_AVITO_SEARCH_URL = 'https://www.avito.ma/fr/maroc/{keywords}';
