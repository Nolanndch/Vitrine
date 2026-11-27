/* One price source for the estimator and its contact summary, in both languages. */
export const isEnglish = () => document.documentElement.lang === 'en';
export const translate = (fr, en, english = isEnglish()) => english ? en : fr;
const pair = (fr, en) => ({ fr, en });
export const rates = {
  sections: {
    base: 20,
    name: pair('Ajout de sections Shopify', 'Add sections to Shopify'),
    included: [
      pair('Ajout dans votre boutique existante', 'Added to your existing store'),
      pair('Mise en forme aux couleurs de votre boutique', 'Styled to match your store'),
      pair('Vérification sur téléphone et ordinateur', 'Checked on phone and desktop')
    ],
    scope: pair(
      '20 € pour une section simple, 40 € pour deux, selon les possibilités de votre thème. Le développement sur mesure et le travail sur les fiches produits sont chiffrés à part.',
      '€20 for one simple section or €40 for two, depending on what your theme supports. Custom development and work on product listings are quoted separately.'
    ),
    options: [
      { id: 'second', price: 20, name: pair('Ajouter une deuxième section simple', 'Add a second simple section') }
    ]
  },
  refonte: {
    base: 150,
    name: pair('Retouches & refonte Shopify', 'Shopify fixes & redesign'),
    included: [
      pair('Amélioration du design de votre boutique', 'Improve your store’s design'),
      pair('Ajustements pour faciliter l’achat sur téléphone', 'Make shopping easier on a phone'),
      pair('Corrections sur votre thème actuel', 'Fix issues in your current theme'),
      pair('Ajout des sections convenues', 'Add the agreed sections'),
      pair('Mise en place de vos filtres de produits', 'Set up your product filters')
    ],
    scope: pair(
      'Je chiffre à part la création de fiches produits et les mises à jour de photos, prix ou variantes de votre catalogue.',
      'Creating product listings and updating your catalogue photos, prices or variants are quoted separately.'
    ),
    external: pair('L’abonnement Shopify et les éventuelles applications payantes restent à votre charge.', 'Your Shopify subscription and any paid apps are charged separately.'),
    options: [
      { id: 'countdown', price: 60, name: pair('Compte à rebours avant un lancement', 'Countdown before a launch') },
      { id: 'bilingual', price: 80, name: pair('Boutique en français et en anglais', 'Store in French and English') },
      { id: 'seo', price: 100, name: pair('Optimisation du chargement et du référencement Google', 'Improve load times and search visibility') }
    ]
  },
  shopify: {
    base: 400,
    name: pair('Boutique Shopify complète', 'Complete Shopify store'),
    included: [
      pair('Design de la boutique à partir de vos inspirations', 'Store design based on your inspiration'),
      pair('Création de vos fiches produits dans Shopify', 'Create your product listings in Shopify'),
      pair('Ajout de vos photos, prix et variantes', 'Add your photos, prices and variants'),
      pair('Rangement de vos produits par collection', 'Organise your products into collections'),
      pair('Configuration des paiements et des livraisons', 'Set up payments and shipping'),
      pair('Connexion de votre nom de domaine et mise en ligne', 'Connect your domain and launch the store'),
      pair('Bandeau d’annonce, guide des tailles, filtres et FAQ', 'Announcement banner, size guide, filters and FAQ'),
      pair('Galerie de photos et compte à rebours de lancement', 'Photo gallery and launch countdown'),
      pair('Boutique en français et en anglais', 'Store in French and English'),
      pair('Optimisation du chargement et du référencement Google', 'Improve load times and search visibility')
    ],
    scope: pair(
      'Le devis précise le nombre de fiches que je crée à partir des photos, tarifs et informations que vous me fournissez.',
      'Your quote specifies how many product listings I’ll create using the photos, prices and details you provide.'
    ),
    external: pair('L’abonnement Shopify, l’achat du domaine et les éventuelles applications payantes restent à votre charge.', 'Your Shopify subscription, domain purchase and any paid apps are charged separately.'),
    options: []
  },
  site: {
    base: 450,
    name: pair('Site web sur mesure', 'Custom website'),
    included: [
      pair('Design de la page à partir de vos inspirations', 'Page design based on your inspiration'),
      pair('Création de votre page d’accueil ou de lancement', 'Build your homepage or launch page'),
      pair('Intégration de vos textes et images', 'Add your copy and images'),
      pair('Adaptation au téléphone, à la tablette et à l’ordinateur', 'Adapt the design for phone, tablet and desktop'),
      pair('Mise en ligne de votre site', 'Publish your website')
    ],
    scope: pair('Les pages supplémentaires sont chiffrées selon vos besoins.', 'Additional pages are quoted based on your needs.'),
    external: pair('L’achat du domaine, l’éventuel hébergement payant et les services tiers (boîtes mail) restent à votre charge.', 'Your domain purchase, any paid hosting and third-party services (mailboxes) are charged separately.'),
    options: [
      { id: 'seo', price: 80, name: pair('Optimisation du site pour la recherche Google', 'Optimise your site for Google Search') },
      { id: 'domain', price: 60, name: pair('Configuration du domaine et des emails professionnels', 'Set up your domain and business email') }
    ]
  },
  saas: {
    base: null,
    name: pair('SaaS & développement sur mesure', 'SaaS & custom development'),
    included: [
      pair('Définition des fonctionnalités utiles dès le lancement', 'Define the features needed at launch'),
      pair('Conception des écrans que vos clients utiliseront', 'Design the screens your customers will use'),
      pair('Développement et test des fonctionnalités convenues', 'Build and test the agreed features')
    ],
    scope: pair(
      'Le devis détaille les fonctions à créer selon votre projet, comme les comptes clients, les abonnements ou la connexion à d’autres outils.',
      'Your quote lists the features your project needs, such as customer accounts, subscriptions or connections to other tools.'
    ),
    external: pair('Les coûts d’hébergement et de services tiers dépendent du fonctionnement de votre application.', 'Hosting and third-party costs depend on how your application works.'),
    options: []
  }
};
export function localised(value, english = isEnglish()) { return value[english ? 'en' : 'fr']; }
export function formatMoney(amount, english = isEnglish()) {
  return amount === null ? translate('Sur devis', 'Custom quote', english) : new Intl.NumberFormat(english ? 'en-IE' : 'fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(amount);
}
export function getQuote(type, optionIds = []) {
  const safeType = Object.hasOwn(rates, type) ? type : 'shopify';
  const rate = rates[safeType];
  const options = rate.options.filter(option => optionIds.includes(option.id));
  return {
    type: safeType, rate, options,
    total: rate.base === null ? null : rate.base + options.reduce((sum, option) => sum + option.price, 0),
    delayKey: rate.base === null || safeType === 'sections' ? 'custom' : safeType === 'refonte' && options.length < 3 ? 'short' : 'standard'
  };
}
export function quoteDelay(quote, english = isEnglish()) {
  if (quote.delayKey === 'custom') return translate('Selon le projet', 'Depends on scope', english);
  return quote.delayKey === 'short' ? translate('3 jours à 1 semaine', '3 days to 1 week', english) : translate('1 à 2 semaines', '1 to 2 weeks', english);
}
export function contactURL(quote) {
  const params = new URLSearchParams({ besoin: quote.type, estimation: '1' });
  if (quote.options.length) params.set('options', quote.options.map(option => option.id).join(','));
  return 'contact.html?' + params;
}
