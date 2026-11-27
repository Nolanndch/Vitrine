const copy = (fr, en) => ({ fr, en });
const choice = (id, label, detail, action) => ({
  id,
  label: copy(...label),
  detail: copy(...detail),
  ...(action && { action: copy(...action) })
});
const question = (fr, en, choices) => ({ title: copy(fr, en), choices });

const goal = question('Qu’aimeriez-vous faire avancer ?', 'What would you like to work on?', [
  choice('sell',
    ['Vendre mes produits en ligne', 'Sell my products online'],
    ['Lancer une boutique ou améliorer celle que j’ai déjà.', 'Launch a store or improve my existing one.']
  ),
  choice('present',
    ['Faire connaître ma marque ou mon activité', 'Showcase my brand or business'],
    ['Présenter mon offre, mes réalisations ou un lancement.', 'Showcase my offer, my work or a launch.']
  ),
  choice('app',
    ['Créer un outil ou un service en ligne', 'Build an online tool or service'],
    ['Permettre à des personnes de se connecter, de s’abonner ou d’utiliser une fonctionnalité.', 'Let people sign in, subscribe or use a feature.']
  ),
  choice('unsure',
    ['Je cherche encore la bonne solution', 'I’m still exploring'],
    ['Partir de ce que mes visiteurs auront besoin de faire.', 'Start with what my visitors will need to do.']
  )
]);

const details = {
  sell: question('Où en êtes-vous avec votre boutique ?', 'Where are you with your store?', [
    choice('shopify',
      ['J’ai déjà une boutique Shopify', 'I already have a Shopify store'],
      ['Le site existe et j’aimerais l’améliorer.', 'The store is live and I’d like to improve it.']
    ),
    choice('new',
      ['Je prépare ma première boutique', 'I’m preparing my first store'],
      ['Je veux mettre mes produits en ligne et gérer mes commandes.', 'I want to list my products online and manage my orders.']
    ),
    choice('other',
      ['Je vends sur une autre plateforme', 'I sell on another platform'],
      ['J’envisage de revoir ma boutique ou de la transférer.', 'I’m considering a redesign or a move.']
    ),
    choice('unsure',
      ['Je n’ai pas encore choisi de plateforme', 'I haven’t picked a platform yet'],
      ['Je veux comprendre ce qui conviendra à ma façon de vendre.', 'I want to see what fits the way I sell.']
    )
  ]),
  present: question('Qu’est-ce que vos visiteurs doivent découvrir en premier ?', 'What should visitors discover first?', [
    choice('business',
      ['Mon activité et ce que je propose', 'My business and what I offer'],
      ['Aider les bonnes personnes à comprendre mon offre et à me joindre.', 'Help the right people understand my offer and get in touch.']
    ),
    choice('launch',
      ['Un produit ou une collection', 'A product or collection'],
      ['Donner un point de rendez-vous pour une sortie, une annonce ou un drop.', 'Give people a place to find a release, announcement or drop.']
    ),
    choice('portfolio',
      ['Mes réalisations', 'My work'],
      ['Montrer ce que je sais faire à travers des exemples concrets.', 'Show what I can do through real examples.']
    ),
    choice('unsure',
      ['J’ai plusieurs choses à présenter', 'I have a few things to showcase'],
      ['J’aimerais trouver le bon point d’entrée pour mes visiteurs.', 'I’d like to find the right starting point for visitors.']
    )
  ]),
  app: question('À quoi servirait votre outil ?', 'What would your tool do?', [
    choice('subscription',
      ['Proposer un service par abonnement', 'Offer a subscription service'],
      ['Donner accès à un espace ou à des fonctionnalités payantes.', 'Give users access to a space or paid features.']
    ),
    choice('ai',
      ['Connecter des données, une IA ou une API', 'Connect data, AI or an API'],
      ['Réunir plusieurs services dans une interface simple à utiliser.', 'Bring several services together in an easy-to-use interface.']
    ),
    choice('internal',
      ['Simplifier une tâche de mon activité', 'Simplify a task in my business'],
      ['Faire gagner du temps à mon équipe ou à mes clients.', 'Save my team or customers time.']
    ),
    choice('unsure',
      ['J’ai une idée à mettre à l’épreuve', 'I have an idea to test'],
      ['Je veux préciser à qui elle sert et dans quel cas.', 'I want to define who it helps and when.']
    )
  ]),
  unsure: question('Qu’aimeriez-vous que vos visiteurs puissent faire en arrivant ?', 'What would you like visitors to do when they arrive?', [
    choice('purchase',
      ['Choisir un produit et l’acheter', 'Choose and buy a product'],
      ['Voir les produits, choisir une variante et payer en ligne.', 'Browse products, choose an option and pay online.']
    ),
    choice('discover',
      ['Comprendre mon offre et me contacter', 'Understand my offer and get in touch'],
      ['Découvrir mes services, mon travail ou mon produit.', 'Discover my services, work or product.']
    ),
    choice('account',
      ['Utiliser une fonctionnalité ou un espace client', 'Use a feature or customer area'],
      ['Se connecter et effectuer une tâche précise.', 'Sign in and complete a specific task.']
    ),
    choice('unsure',
      ['J’ai besoin d’en parler pour le savoir', 'I need to talk it through'],
      ['J’ai une idée mais je cherche encore le bon format.', 'I have an idea and I’m still looking for the right format.']
    )
  ])
};

const priorities = {
  refonte: question('Quel changement ferait le plus de différence pour votre boutique ?', 'What change would make the biggest difference to your store?', [
    choice('sections',
      ['Ajouter une ou deux sections', 'Add one or two sections'],
      ['Par exemple, ajouter une FAQ, un bandeau ou ranger les produits d’une collection par ordre alphabétique.', 'For example, add an FAQ, a banner or show a collection in alphabetical order.'],
      ['Préparez le lien de la page et un exemple de ce que vous voulez y ajouter. Je vérifierai ce que permet votre thème et je vous confirmerai le prix.', 'Share the page link and an example of what you want to add. I’ll check what your theme supports and confirm the price.']
    ),
    choice('mobile',
      ['Rendre l’achat plus simple sur mobile', 'Make it easier to buy on mobile'],
      ['Aider mes clients à trouver un produit et à l’ajouter au panier.', 'Help customers find a product and add it to their cart.'],
      ['Prenez un produit qui se vend bien et testez son parcours sur téléphone, de la fiche au panier. Repérez l’étape où vous hésitez ou devez revenir en arrière.', 'Take a bestselling product and test its journey on a phone, from product page to cart. Note where you hesitate or have to go back.']
    ),
    choice('design',
      ['Retrouver l’univers de ma marque', 'Make the store feel like my brand'],
      ['Mettre à jour le design, les visuels ou la présentation des produits.', 'Update the design, images or product presentation.'],
      ['Choisissez la page qui représente le moins bien votre marque aujourd’hui et deux références visuelles. Ce sera un point de départ pour faire évoluer le thème.', 'Pick the page that least reflects your brand today and two visual references. That gives us a starting point for the theme update.']
    ),
    choice('drop',
      ['Préparer mon prochain drop', 'Prepare my next drop'],
      ['Prévoir les pages et sections utiles au lancement.', 'Plan the pages and sections the launch needs.'],
      ['Notez la date du drop et les produits à mettre en avant. Identifiez ensuite la première page que vos clients ouvriront le jour du lancement.', 'Note the drop date and products you want to feature. Then identify the first page customers will open on launch day.']
    )
  ]),
  shopify: question('Quelle est votre priorité pour la mise en ligne ?', 'What is your priority for launch?', [
    choice('first',
      ['Pouvoir prendre mes premières commandes', 'Take my first orders'],
      ['Avoir mes produits, les paiements et la livraison prêts.', 'Get my products, checkout and shipping ready.'],
      ['Préparez une première fiche produit avec son prix, ses photos et ses variantes. Listez aussi les pays vers lesquels vous comptez expédier dès le départ.', 'Draft your first product page with its price, photos and variants. List the countries you plan to ship to from day one.']
    ),
    choice('drop',
      ['Être prêt pour une sortie ou un drop', 'Be ready for a release or drop'],
      ['Construire la boutique autour d’une date ou d’une collection.', 'Build the store around a date or collection.'],
      ['Fixez la date cible et la liste des produits disponibles ce jour-là. Cela permet de planifier la boutique et de tester une commande avant le lancement.', 'Set a target date and list the products available that day. That lets us plan the store and test an order before launch.']
    ),
    choice('catalogue',
      ['Organiser mon catalogue', 'Organise my catalogue'],
      ['Structurer mes collections pour que les produits soient faciles à trouver.', 'Structure collections so products are easy to find.'],
      ['Regroupez vos produits comme un client les chercherait. Prenez cinq exemples et précisez leurs variantes pour dessiner les premières collections.', 'Group your products the way a customer would look for them. Pick five examples and note their variants to sketch the first collections.']
    )
  ]),
  migration: question('Qu’est-ce qui compte le plus si vous changez de plateforme ?', 'What matters most if you switch platforms?', [
    choice('catalogue',
      ['Emporter mon catalogue', 'Bring my catalogue over'],
      ['Garder mes fiches, photos, variantes ou stocks.', 'Keep my product pages, images, variants or stock.'],
      ['Regardez ce que votre plateforme permet d’exporter et choisissez une fiche avec plusieurs variantes. On pourra vérifier précisément ce qu’il faut reprendre.', 'Check what your platform allows you to export and pick one product with several variants. We can check exactly what needs to carry over.']
    ),
    choice('visibility',
      ['Préserver la visibilité de ma boutique', 'Keep my store easy to find'],
      ['Garder des accès fiables aux pages que mes clients connaissent.', 'Keep the pages customers already know accessible.'],
      ['Listez les pages qui attirent le plus de visites et les liens que vous partagez le plus. Cela permettra de préparer les redirections avant le changement.', 'List the pages that get the most traffic and the links you share most often. That helps us plan redirects before the move.']
    ),
    choice('management',
      ['Simplifier la gestion au quotidien', 'Make day-to-day management easier'],
      ['Passer moins de temps sur le catalogue, les stocks ou les commandes.', 'Spend less time on the catalogue, stock or orders.'],
      ['Notez deux tâches que vous répétez chaque semaine et ce qui vous ralentit. On pourra les tester sur Shopify avant de décider du transfert.', 'Note two jobs you do every week and what slows you down. We can test them on Shopify before deciding on a move.']
    )
  ]),
  site: question('Qu’aimeriez-vous obtenir grâce à ce site ?', 'What would you like this site to achieve?', [
    choice('leads',
      ['Recevoir des demandes de contact', 'Get enquiries'],
      ['Faire en sorte que les bonnes personnes sachent comment me joindre.', 'Make it easy for the right people to get in touch.'],
      ['Écrivez en une phrase qui vous aidez et avec quoi. Choisissez ensuite l’action principale à proposer sur la page, par exemple écrire un message ou réserver un appel.', 'Write one sentence about who you help and what you do for them. Then choose the main action for the page, such as sending a message or booking a call.']
    ),
    choice('launch',
      ['Donner envie de suivre un lancement', 'Get people interested in a launch'],
      ['Expliquer ce qui arrive et comment rester au courant.', 'Explain what’s coming and how to stay informed.'],
      ['Rassemblez un visuel fort, la date si elle est connue et l’action que le visiteur peut déjà faire, comme s’inscrire aux nouvelles du lancement.', 'Gather one strong visual, the date if you have it and something visitors can do now, such as signing up for launch updates.']
    ),
    choice('trust',
      ['Donner confiance dans mon travail', 'Build confidence in my work'],
      ['Montrer des exemples pour aider les visiteurs à se décider.', 'Show examples that help visitors make up their minds.'],
      ['Choisissez deux réalisations. Pour chacune, notez le besoin de départ, ce que vous avez fait et le résultat obtenu. Cela donne du relief à la page et aide vos visiteurs à se projeter.', 'Choose two projects. For each, note the original need, what you did and the result. That gives the page substance and helps visitors picture working with you.']
    )
  ]),
  saas: question('Qu’est-ce que la première version doit permettre de faire ?', 'What should the first version let people do?', [
    choice('onboarding',
      ['Accéder au service et commencer à l’utiliser', 'Access the service and start using it'],
      ['Prévoir les étapes du premier accès et, si besoin, un paiement.', 'Plan the first-time experience and payment if needed.'],
      ['Décrivez les étapes entre l’arrivée d’un utilisateur et sa première utilisation réussie. Précisez à quel moment un compte ou un paiement devient nécessaire.', 'Describe the steps from a user’s arrival to their first successful use. Note when an account or payment becomes necessary.']
    ),
    choice('workflow',
      ['Terminer une tâche précise', 'Complete a specific task'],
      ['Simplifier une action aujourd’hui trop manuelle ou dispersée.', 'Simplify something that is now manual or spread across tools.'],
      ['Prenez un cas réel et décrivez comment la tâche est faite aujourd’hui. Notez l’étape qui prend le plus de temps et le résultat attendu à la fin.', 'Take a real example and describe how the task is done today. Note the slowest step and the result you need at the end.']
    ),
    choice('integration',
      ['Exploiter des données ou un service existant', 'Use existing data or a third-party service'],
      ['Faire circuler des informations entre des outils ou une API.', 'Move information between tools or through an API.'],
      ['Listez les outils à connecter, les données qui entrent et le résultat à produire. Un exemple sans données personnelles suffit pour cadrer un premier test.', 'List the tools to connect, the input and the expected output. One example without personal data is enough to scope an initial test.']
    )
  ]),
  scope: question('Qu’est-ce qui vous aiderait le plus à avancer ?', 'What would help you move forward?', [
    choice('format',
      ['Choisir un format adapté', 'Choose the right format'],
      ['Comprendre quelle solution correspond à mon idée.', 'Understand what solution fits my idea.'],
      ['Décrivez une personne qui utiliserait le site et la première chose qu’elle devrait y faire. Je pourrai vous proposer un format à partir de ce scénario.', 'Describe someone who would use the site and the first thing they should do there. I can suggest a format based on that scenario.']
    ),
    choice('budget',
      ['Me faire une idée du budget', 'Get a sense of the budget'],
      ['Comprendre ce que je peux faire avec l’enveloppe que j’ai en tête.', 'Understand what I can do with the budget I have in mind.'],
      ['Notez votre enveloppe indicative si vous en avez une et le résultat indispensable pour démarrer. On pourra chiffrer en priorité ce qui vous sera utile.', 'Note your rough budget if you have one and the outcome you need to get started. We can price the essentials first.']
    ),
    choice('timing',
      ['Comprendre ce qui est faisable d’ici une date', 'Find out what’s feasible by a date'],
      ['Savoir quoi préparer avant un lancement ou un rendez-vous.', 'Know what to prepare before a launch or event.'],
      ['Indiquez la date cible, ce qui est déjà prêt et ce qui doit absolument fonctionner ce jour-là. Cela donne de quoi estimer une première version réaliste.', 'Share the target date, what is ready and what absolutely needs to work that day. That gives us enough to estimate a realistic first version.']
    )
  ])
};

export function recommendService(answers) {
  const [goal, detail, priority] = answers;
  if (goal === 'sell') {
    if (detail === 'shopify') return priority === 'sections' ? 'sections' : 'refonte';
    return 'shopify';
  }
  if (goal === 'present') return 'site';
  if (goal === 'app') return 'saas';
  if (goal === 'unsure') {
    const services = { purchase: 'shopify', discover: 'site', account: 'saas' };
    return Object.hasOwn(services, detail) ? services[detail] : null;
  }
  return null;
}

export const serviceAnchors = { sections: 'sections', refonte: 'refonte', shopify: 'boutique', site: 'site', saas: 'developpement' };

export function guideQuestion(step, answers) {
  if (step === 0) return goal;
  if (step === 1) return Object.hasOwn(details, answers[0]) ? details[answers[0]] : undefined;
  if (answers[0] === 'sell' && answers[1] === 'other') return priorities.migration;
  return priorities[recommendService(answers.slice(0, 2)) ?? 'scope'];
}

export function readGuide(value) {
  const answers = value?.split('.');
  if (answers?.length !== 3) return null;
  const selections = answers.map((id, step) => guideQuestion(step, answers)?.choices.find(option => option.id === id));
  if (selections.some(selection => !selection)) return null;
  return { type: recommendService(answers), selections };
}
