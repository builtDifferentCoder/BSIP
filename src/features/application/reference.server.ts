import 'server-only';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoney, site } from '@/config/site';

const sample = readFileSync(join(
  process.cwd(), 'context/reference/BASIP_Online_Application_Form_SAMPLE_v10.html',
), 'utf8').replaceAll('\r\n', '\n');

function section(pattern: RegExp, name: string) {
  const content = pattern.exec(sample)?.[1];
  if (!content) throw new Error(`The approved BASIP sample is missing its ${name}.`);
  return content;
}

function replace(source: string, expected: string, replacement: string) {
  if (!source.includes(expected)) throw new Error(`The approved sample changed near: ${expected.slice(0, 80)}`);
  return source.replaceAll(expected, () => replacement);
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function applicationMarkup() {
  let form = section(/(<form id="appForm"[\s\S]*?<\/form>)/, 'application form');
  form = replace(form, ' onsubmit="return false;"', ' method="post"');
  form = form.replace(
    /<label>([\s\S]*?)<\/label>(\s*<(?:input|select) id="([^"]+)")/g,
    (match: string, label: string, control: string, id: string) =>
      label.includes('<label') || label.includes('</label>') || /<(?:input|select)/.test(label)
        ? match
        : `<label for="${id}">${label}</label>${control}`,
  );
  form = form.replace(
    /(<div class="checkline"><input id="([^"]+)" type="checkbox">)<span>(.*?)<\/span><\/div>/g,
    '$1<label for="$2">$3</label></div>',
  );
  form = replace(form, '<div class="terms">', '<div class="terms" tabindex="0">');
  form = replace(form, '<div id="resultBox"></div>', '<div id="resultBox" aria-live="polite"></div>');
  form = replace(form, '<div id="successBox"></div>', '<div id="successBox" aria-live="polite"></div>');

  for (const [original, total] of [['Rs. 1,500', 1], ['Rs. 3,000', 2], ['Rs. 4,500', 3]] as const) {
    form = replace(form, original, escapeHtml(formatMoney(total * site.feePerPost)));
  }
  form = replace(form, 'each up to 5 MB', `each up to ${site.maxUploadMb} MB`);
  form = replace(form, 'max="2026"', `max="${site.recruitmentYear}"`);
  return form;
}

/** Mount the checked-in sample's browser logic on this form only. */
export function applicationScript() {
  let script = section(/<script>\s*([\s\S]*?)<\/script>/, 'form script');
  script = replace(script, 'document.getElementById(id)', 'root.querySelector("#" + id)');
  script = replace(script, 'document.querySelector', 'root.querySelector');
  script = replace(script, 'var CLOSING_DATE = null;', 'var CLOSING_DATE = config.closingDate;');
  script = replace(script, 'fee: 1500', 'fee: config.fee');
  script = replace(script, 'p.fee.toLocaleString()', 'htmlMoney(p.fee)');
  script = replace(script, 'totalFee().toLocaleString()', 'htmlMoney(totalFee())');
  script = replace(script, 'fee.toLocaleString()', 'htmlMoney(fee)');
  script = replace(script, 'Fee: <b>Rs. ', 'Fee: <b>');
  script = replace(script, '— Fee Rs. ', '— Fee ');
  script = replace(script, 'Total fee: Rs. ', 'Total fee: ');
  script = replace(script, '</b> — Rs. 1,500 per post ticked."', '</b> — " + htmlMoney(config.fee) + " per post ticked."');
  script = replace(script, 'textContent = "Rs. " + htmlMoney(fee)', 'textContent = money(fee)');
  script = replace(script, '(total fee <b>Rs. ', '(total fee <b>');
  script = replace(script, 'total fee is <b>Rs. ', 'total fee is <b>');
  script = replace(script, '<b>Total fee:</b> Rs. ', '<b>Total fee:</b> ');
  script = replace(script, 'age < 18 || age > 25', 'age < config.minimumAge || age > config.maximumAge');
  script = replace(script, 'advertised 18–25 years', 'advertised " + config.minimumAge + "–" + config.maximumAge + " years');
  script = replace(script, '"1BILL-ETTA-" + String(', 'config.voucherPrefix + String(');
  script = replace(script, '"BASIP-2026-" + String(', 'config.applicationPrefix + String(');
  script = replace(script, 'max="2026"', 'max="\' + config.recruitmentYear + \'"');
  script = replace(script, 'v("qualOther") ? v("qualOther") : "Others — specify"', '$("qualOther").value.trim() || "Others — specify"');
  script = replace(script, 'label.innerHTML = "<b>" + txt + "</b>";', 'label.firstElementChild.textContent = txt;');
  script = replace(script, 'p.licCat !== "B1/B2" && tq !== p.licCat',
    '(p.licCat === "B1/B2" ? tq !== "B1" && tq !== "B2" : tq !== p.licCat)');
  script = replace(script, '"<li>" + x + "</li>"', '"<li>" + esc(x) + "</li>"');
  script = replace(script, 'scrollIntoView({ behavior: "smooth" })', 'scrollIntoView()');
  script = replace(script, 'var LAST_SUBMIT = null;\n', '');
  script = script.replace(/function csvCell[\s\S]*?(?=function onSubmit)/, '');
  script = script.replace(/^.*id="csvBtn".*\n/m, '');
  script = script.replace(/  LAST_SUBMIT = [\s\S]*?if \(cb\) cb\.addEventListener\("click", downloadCSV\);\n/, '');
  script = replace(script, " + appNo + '</div>'", " + esc(appNo) + '</div>'");
  script = replace(script, ' + $("voucherNo").textContent + ', ' + esc($("voucherNo").textContent) + ');
  script = replace(script, 'onclick="location.reload()"', 'id="anotherApplication"');
  script = replace(script, '$("successBox").scrollIntoView();',
    '$("anotherApplication").addEventListener("click", () => location.reload());\n  $("successBox").scrollIntoView();');
  script = replace(script, 'function checkEligibility() {', 'function checkEligibility() {\n  resetEligibility();');

  const config = {
    fee: site.feePerPost,
    currency: site.currencyLabel,
    closingDate: site.closingDate,
    recruitmentYear: site.recruitmentYear,
    minimumAge: site.minimumAge,
    maximumAge: site.maximumAge,
    voucherPrefix: site.voucherPrefix,
    applicationPrefix: site.applicationPrefix,
    paymentMethods: site.paymentMethods,
    allowedUploadTypes: site.allowedUploadTypes,
    maxUploadBytes: site.maxUploadBytes,
    maxUploadMb: site.maxUploadMb,
  };

  return `(() => {
const root = document.currentScript?.parentElement;
if (!root) return;
const config = ${JSON.stringify(config)};
const formatNumber = new Intl.NumberFormat('en-PK');
function money(amount) {
  return config.currency + ' ' + formatNumber.format(amount);
}
function htmlMoney(amount) { return esc(money(amount)); }

${script}

function resetEligibility() {
  paid = false;
  $("resultBox").textContent = "";
  $("payStatus").textContent = "";
  $("voucherNo").textContent = "—";
  $("agreeTerms").checked = false;
  $("submitBtn").disabled = true;
  $("successBox").textContent = "";
  show($("payCard"), false);
  show($("declCard"), false);
}

const form = $("appForm");
form.addEventListener('submit', (event) => event.preventDefault());
const methods = [...root.querySelectorAll('input[name="paymethod"]')];
for (const method of methods) {
  if (!config.paymentMethods.includes(method.value)) method.closest('label').remove();
}
for (const value of config.paymentMethods) {
  const method = methods.find((input) => input.value === value);
  if (method) $("payBtn").before(method.closest('label'));
}
const firstMethod = root.querySelector('input[name="paymethod"]:not(:disabled)');
if (firstMethod) firstMethod.checked = true;

function fieldName(control) {
  const wrapper = control.closest('.checkline');
  if (control.type === 'checkbox' && wrapper?.querySelector('b')) {
    return wrapper.querySelector('b').textContent.trim();
  }

  const previous = control.previousElementSibling;
  if (previous?.matches('label, .muted')) return previous.textContent.trim();
  const cell = control.closest('td');
  if (cell) {
    const table = cell.closest('table');
    const header = table.rows[0]?.cells[cell.cellIndex]?.textContent.trim();
    const rowName = cell.parentElement.dataset.sw;
    if (header) return [rowName, header].filter(Boolean).join(' — ');
  }
  return control.placeholder || control.name || 'File';
}

let fieldIndex = 0;
function connectLabels() {
  for (const control of form.querySelectorAll('input, select, textarea')) {
    if (control.type === 'file') {
      const accepted = control.accept.split(',').filter((type) => config.allowedUploadTypes.includes(type));
      control.accept = accepted.join(',');
    }

    if (control.type === 'hidden' || control.labels?.length || control.hasAttribute('aria-label')) continue;
    const previous = control.previousElementSibling;
    if (previous?.matches('label') && !previous.htmlFor) {
      control.id ||= 'sample-field-' + ++fieldIndex;
      previous.htmlFor = control.id;
    } else {
      control.setAttribute('aria-label', fieldName(control));
    }

  }
}

form.addEventListener('input', (event) => {
  if (event.target.closest('.card') && !event.target.closest('#payCard, #declCard')) resetEligibility();
});
form.addEventListener('change', (event) => {
  const control = event.target;
  if (!(control instanceof HTMLInputElement) || control.type !== 'file') return;
  const accepted = control.accept.split(',').filter(Boolean);
  for (const file of control.files) {
    const extension = /\\.[^.]+$/.exec(file.name)?.[0].toLowerCase();
    if (!accepted.includes(extension) || file.size > config.maxUploadBytes) {
      control.value = '';
      const error = document.createElement('p');
      error.className = 'result warn';
      error.setAttribute('role', 'alert');
      error.textContent = 'Choose a file in an accepted format, up to ' + config.maxUploadMb + ' MB.';
      control.nextElementSibling?.matches('[data-file-error]') && control.nextElementSibling.remove();
      error.dataset.fileError = '';
      control.after(error);
      return;
    }
  }
  if (control.nextElementSibling?.matches('[data-file-error]')) control.nextElementSibling.remove();
});

connectLabels();
const labelsObserver = new MutationObserver(connectLabels);
labelsObserver.observe(form, { childList: true, subtree: true });
root.addEventListener('basip-unmount', () => labelsObserver.disconnect(), { once: true });
})();`;
}
