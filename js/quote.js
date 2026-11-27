import { rates, localised, translate, formatMoney, getQuote, quoteDelay, contactURL } from './pricing.js?v=3';
import { readGuide } from './guide-model.js?v=2';

const simulator = document.getElementById('simulateur');
const needs = document.getElementById('quoteNeeds');
const result = document.getElementById('estimation');
const prompt = document.getElementById('quotePrompt');
const options = document.getElementById('quoteOptions');
const optionList = options.querySelector('div');
const included = document.getElementById('quoteIncluded');
const details = document.getElementById('quoteDetails');
const extra = document.getElementById('quoteIncludedExtra');
const params = new URLSearchParams(location.search);
const initialType = params.get('type');
const project = params.get('projet');
const projectType = readGuide(project)?.type;
const compact = matchMedia('(max-width: 700px)');

function update(quote) {
  document.getElementById('quoteTitle').textContent = localised(quote.rate.name);
  document.getElementById('quoteTotal').textContent = formatMoney(quote.total);
  document.getElementById('quoteDelay').textContent = quote.delayKey === 'custom'
    ? translate('Délai à convenir', 'Timeline to be agreed')
    : translate('Délai indicatif · ', 'Typical timeline · ') + quoteDelay(quote);
  const contact = new URL(contactURL(quote), location.href);
  const url = new URL(location.href);
  if (projectType === quote.type) {
    contact.searchParams.set('projet', project);
    url.searchParams.set('projet', project);
  } else {
    url.searchParams.delete('projet');
  }
  document.getElementById('quoteContact').href = contact.href;
  url.searchParams.set('type', quote.type);
  if (quote.options.length) url.searchParams.set('options', quote.options.map(option => option.id).join(','));
  else url.searchParams.delete('options');
  history.replaceState(null, '', url);
  document.querySelectorAll('a[hreflang]').forEach(link => { link.href = link.href.split(/[?#]/)[0] + url.search + url.hash; });
}

function includedItem(item) {
  const line = document.createElement('li');
  line.textContent = localised(item);
  return line;
}

function render(type, optionIds = []) {
  const quote = getQuote(type, optionIds);
  const { rate } = quote;
  const selected = new Set(quote.options.map(option => option.id));

  included.replaceChildren(...rate.included.slice(0, 3).map(includedItem));
  extra.replaceChildren(...rate.included.slice(3).map(includedItem));
  details.open = false;
  details.hidden = !extra.children.length;
  document.getElementById('quoteScope').textContent = localised(rate.scope);

  optionList.replaceChildren(...rate.options.map(option => {
    const label = document.createElement('label');
    label.className = 'g-option';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = option.id;
    input.checked = selected.has(option.id);
    const name = document.createElement('span');
    name.textContent = localised(option.name);
    const price = document.createElement('strong');
    price.textContent = '+ ' + formatMoney(option.price);
    label.append(input, name, price);
    return label;
  }));
  options.hidden = !rate.options.length;
  const external = document.getElementById('quoteExternal');
  external.hidden = !rate.external;
  external.textContent = rate.external ? localised(rate.external) : '';

  prompt.hidden = true;
  result.hidden = false;
  update(quote);
}

function choicePrice(type) {
  const base = formatMoney(rates[type].base);
  if (type === 'sections') return base + ' / ' + formatMoney(getQuote(type, ['second']).total);
  return rates[type].base === null ? base : translate('Dès ', 'From ') + base;
}

needs.querySelectorAll('input').forEach(input => {
  input.checked = input.value === initialType;
  input.closest('label').querySelector('.g-quote-choice-price').textContent = choicePrice(input.value);
});

needs.addEventListener('change', event => render(event.target.value));
needs.addEventListener('click', event => {
  if (!event.detail || !compact.matches || !event.target.closest('label')) return;
  requestAnimationFrame(() => result.scrollIntoView({ block: 'start', behavior: 'instant' }));
});

options.addEventListener('change', () => {
  const type = needs.querySelector('input:checked').value;
  const selected = [...optionList.querySelectorAll('input:checked')].map(input => input.value);
  update(getQuote(type, selected));
});

if (Object.hasOwn(rates, initialType)) render(initialType, (params.get('options') || '').split(','));
simulator.hidden = false;
