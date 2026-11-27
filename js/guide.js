import { guideQuestion, readGuide, serviceAnchors } from './guide-model.js?v=2';
import { formatMoney, rates, localised, translate as t } from './pricing.js?v=2';

const guide = document.querySelector('[data-guide]');
const content = guide.querySelector('[data-guide-content]');
const heading = guide.querySelector('#guide-heading');
const startTitle = heading.textContent;
const intro = guide.querySelector('.guide-intro');
const next = guide.querySelector('[data-guide-next]');
const back = guide.querySelector('[data-guide-back]');
const reset = guide.querySelector('[data-guide-reset]');
const count = guide.querySelector('[data-guide-count]');
const progress = guide.querySelector('progress');
const total = progress.max;
let step = 0;
let answers = [];

function explanation(type, detail) {
  if (type === 'sections') return t('Je peux ajouter directement à votre boutique une section simple compatible avec votre thème, comme une FAQ ou un bandeau.', 'I can add a simple section your theme supports directly to your store, such as an FAQ or banner.');
  if (type === 'refonte') return t('On peut travailler sur le thème de votre boutique actuelle et commencer par le changement qui compte le plus pour vous.', 'We can work on your existing store theme and start with the change that matters most to you.');
  if (type === 'shopify' && detail === 'other') return t('Shopify est une piste à explorer pour votre boutique. Regardons ensemble ce qu’il faut reprendre de votre site actuel avant de chiffrer le transfert.', 'Shopify is an option for your store. Let’s review what needs to carry over from your current site before pricing the move.');
  if (type === 'shopify') return t('Une boutique Shopify réunit vos produits, vos paiements et vos livraisons au même endroit. Vous pourrez gérer vos commandes dès la mise en ligne.', 'A Shopify store brings your products, payments and shipping together. You can manage your orders as soon as it goes live.');
  if (type === 'site' && detail === 'launch') return t('Une page dédiée donne à votre lancement un point de rendez-vous que vous pouvez partager partout, de votre bio aux messages envoyés à vos clients.', 'A dedicated page gives your launch one place you can share everywhere, from your bio to messages to customers.');
  if (type === 'site' && detail === 'portfolio') return t('Un portfolio permet à vos visiteurs de découvrir votre façon de travailler à travers vos projets et de vous contacter depuis le même site.', 'A portfolio lets visitors get to know how you work through your projects and contact you from the same site.');
  if (type === 'site') return t('Un site sur mesure peut donner à votre offre une page claire et aider vos visiteurs à savoir quoi faire ensuite.', 'A custom website can give your offer a clear home and help visitors know what to do next.');
  if (type === 'saas') return t('Pour cadrer votre application, je partirais d’un scénario d’utilisation concret. Il aidera à choisir les fonctionnalités de la première version.', 'I’d start scoping your application from one real use case. That will help us choose the features for the first version.');
}

function renderResult() {
  const project = answers.join('.');
  const { type, selections: [, detail, priority] } = readGuide(project);
  const rate = rates[type];
  const migration = type === 'shopify' && detail.id === 'other';
  const title = migration
    ? t('Étudier un transfert vers Shopify', 'Explore a move to Shopify')
    : rate ? localised(rate.name) : t('Cadrer votre projet', 'Define your project');
  const canEstimate = rate?.base != null && !migration;
  const contact = 'contact.html?' + new URLSearchParams({ besoin: type ?? 'autre', projet: project });
  const estimate = 'tarifs.html?' + new URLSearchParams({ type, projet: project }) + '#simulateur';
  const contactLabel = t('En parler avec Nolann', 'Talk to Nolann');
  const price = canEstimate
    ? `${t('Dès', 'From')} ${formatMoney(rate.base)}`
    : rate && t('Sur devis', 'Custom quote');

  content.innerHTML = `
    <div class="guide-result">
      <h3 id="guide-current" tabindex="-1">${title}</h3>
      ${type ? `<p>${explanation(type, detail.id)}</p>` : ''}
      <div class="guide-result-summary">
        <div><strong>${t('Votre situation', 'Your situation')}</strong><p>${localised(detail.label)}</p></div>
        <div><strong>${t('Votre priorité', 'Your priority')}</strong><p>${localised(priority.label)}</p></div>
      </div>
      <div class="result-preparation">
        <strong>${t('Par quoi commencer', 'Where to start')}</strong>
        <p>${localised(priority.action)}</p>
      </div>
      ${price ? `<p class="guide-price">${price}</p>` : ''}
      <div class="g-service-actions">
        <a href="${canEstimate ? estimate : contact}" class="g-pill g-glass g-pill-dark">${canEstimate ? t('Estimer mon projet', 'Estimate my project') : contactLabel} <span aria-hidden="true">↗</span></a>
        ${canEstimate ? `<a href="${contact}" class="text-link">${contactLabel} <span aria-hidden="true">↗</span></a>` : ''}
        ${type ? `<a href="#${serviceAnchors[type]}" class="text-link">${t('Voir la prestation', 'Explore the service')} <span aria-hidden="true">↓</span></a>` : ''}
      </div>
    </div>`;
  window.TakuzoGlass?.enhance(content);
}

function render(focus = true) {
  const result = step === total;
  heading.textContent = result ? t('Votre recommandation', 'Your recommendation') : startTitle;
  count.hidden = result;
  if (!result) count.textContent = t(`Question ${step + 1} sur ${total}`, `Question ${step + 1} of ${total}`);
  progress.value = Math.min(step + 1, total);
  intro.hidden = step !== 0;
  next.hidden = result;
  back.hidden = step === 0;
  reset.hidden = !result;

  if (result) {
    renderResult();
  } else {
    const question = guideQuestion(step, answers);
    content.innerHTML = `
      <fieldset>
        <legend id="guide-current" tabindex="-1">${localised(question.title)}</legend>
        <div class="guide-answers">${question.choices.map(choice => `
          <label class="guide-answer">
            <input type="radio" name="guide-answer" value="${choice.id}" ${answers[step] === choice.id ? 'checked' : ''}>
            <span><strong>${localised(choice.label)}</strong><small>${localised(choice.detail)}</small></span>
          </label>`).join('')}</div>
      </fieldset>`;
    next.textContent = step === total - 1 ? t('Voir ma recommandation →', 'See my recommendation →') : t('Continuer →', 'Continue →');
    next.disabled = !answers[step];
  }

  if (focus) {
    const current = document.getElementById('guide-current');
    current.focus({ preventScroll: true });
    const top = guide.getBoundingClientRect().top;
    if (top < 0 || current.getBoundingClientRect().bottom > window.innerHeight) {
      guide.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
}

content.addEventListener('change', event => {
  if (!event.target.matches('input[name="guide-answer"]')) return;
  if (answers[step] !== event.target.value) answers = answers.slice(0, step + 1);
  answers[step] = event.target.value;
  next.disabled = false;
});
next.addEventListener('click', () => {
  if (!answers[step]) return;
  step += 1;
  render();
});
back.addEventListener('click', () => {
  step -= 1;
  render();
});
reset.addEventListener('click', () => {
  answers = [];
  step = 0;
  render();
});
guide.hidden = false;
render(false);
