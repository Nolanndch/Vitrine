import { rates, localised, translate, formatMoney, getQuote, quoteDelay, contactURL } from './pricing.js?v=2';
import { readGuide } from './guide-model.js?v=2';
const select = document.getElementById('projectType');
const options = document.getElementById('quoteOptions');
const params = new URLSearchParams(location.search);
const initialType = params.get('type');
const project = params.get('projet');
const projectType = readGuide(project)?.type;
select.value = Object.hasOwn(rates, initialType) ? initialType : 'shopify';
let selected = (params.get('options') || '').split(',');
function update() {
  const quote = getQuote(select.value, selected);
  document.getElementById('quoteTotal').textContent = formatMoney(quote.total);
  document.getElementById('quoteDelay').textContent = translate('Délai indicatif : ', 'Typical timeline: ') + quoteDelay(quote);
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
function renderOptions() {
  const rate = rates[select.value];
  selected = selected.filter(id => rate.options.some(option => option.id === id));
  options.replaceChildren();
  if (rate.options.length) {
    const legend = document.createElement('p'); legend.className = 'g-options-title'; legend.textContent = translate('Options à ajouter', 'Optional extras'); options.append(legend);
    rate.options.forEach(option => {
      const label = document.createElement('label'); label.className = 'g-option';
      const input = document.createElement('input'); input.type = 'checkbox'; input.value = option.id; input.checked = selected.includes(option.id);
      const name = document.createElement('span'); name.textContent = localised(option.name);
      const price = document.createElement('strong'); price.textContent = '+ ' + formatMoney(option.price);
      label.append(input, name, price); options.append(label);
    });
  }
  const included = rate.included.map(item => {
    const pill = document.createElement('li');
    const mark = document.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '✓';
    pill.append(mark, localised(item));
    return pill;
  });
  document.getElementById('quoteIncluded').replaceChildren(...included);
  document.getElementById('quoteScope').textContent = localised(rate.scope);
  const external = document.getElementById('quoteExternal');
  external.hidden = !rate.external;
  external.textContent = rate.external ? localised(rate.external) : '';
  update();
}
select.addEventListener('change', () => { selected = []; renderOptions(); });
options.addEventListener('change', () => { selected = [...options.querySelectorAll('input:checked')].map(input => input.value); update(); });
window.addEventListener('pageshow', () => { selected = [...options.querySelectorAll('input:checked')].map(input => input.value); renderOptions(); });
renderOptions();
