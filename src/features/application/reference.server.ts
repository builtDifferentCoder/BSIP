import 'server-only';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoney, site } from '@/config/site';
import { licenceBlocksForCategories, licenceCategories, licenceFields } from './logic/derive';
import { testCenters, testCentreLabel } from './test-centers';
import { trainingDateError, trainingDuration } from './training-duration';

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
  const trainingBlocks = licenceCategories.map((category) => {
    const input = (field: string, label: string, attributes: string) => {
      const id = 'training-' + category + '-' + field;
      return `<label for="${id}">${label}</label><input id="${id}" data-field="${field}" ${attributes} disabled>`;
    };
    return `<div class="orgblock hidden" data-licence="${category}">
      <h4>${category} — training details</h4>
      ${input('institute', 'Name of training institute', 'type="text" maxlength="120"')}
      ${input('supervisor', 'Name of supervisor', 'type="text" maxlength="80"')}
      <div class="filebox">${input('certificate', 'Technical qualification certificate', 'type="file" accept=".jpg,.jpeg,.png,.pdf"')}</div>
      <div class="row2">
        <div>${input('from', 'From', 'type="date"')}</div>
        <div>${input('to', 'To', 'type="date"')}</div>
      </div>
      <p class="muted" data-training-duration aria-live="polite"></p>
    </div>`;
  }).join('');
  form = replace(form, section(/(      <p class="hint" id="techQualHint">[\s\S]*?)(?=\n\n      <h3>PCAA Licence)/,
    'technical qualification fields'), `      <p class="hint">Fill in the training details for the licence required by the posts you ticked.</p>
      <p class="hint hidden" id="licenceAlternatives">Fill in at least one: B1 or B2.</p>
      ${trainingBlocks}`);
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
  const centerOptions = testCenters.map((center) => {
    const label = escapeHtml(center);
    return `      <option value="${label}">${testCentreLabel(center)}</option>`;
  }).join('\n');
  form = replace(form, '<!-- STEP 6 : ELIGIBILITY CHECK -->', `<div class="card">
    <h2><span class="step">5</span> Test Centers</h2>
    <label for="testCenter">Preferred test centre <span class="req" aria-hidden="true">*</span></label>
    <select id="testCenter" name="testCenter" required>
      <option value="">— Select a test center —</option>
${centerOptions}
    </select>
  </div>

  <!-- ELIGIBILITY CHECK -->`);
  form = replace(form, '<span class="step">5</span> Check Eligibility', '<span class="step">6</span> Check Eligibility');
  form = replace(form, '<span class="step">6</span> Payment', '<span class="step">7</span> Payment');
  form = replace(form, '<span class="step">7</span> Declaration &amp; Submit', '<span class="step">8</span> Declaration &amp; Submit');

  for (const [original, total] of [['Rs. 1,500', 1], ['Rs. 3,000', 2], ['Rs. 4,500', 3]] as const) {
    form = replace(form, original, escapeHtml(formatMoney(total * site.feePerPost)));
  }
  form = replace(form, 'each up to 5 MB', `each up to ${site.maxUploadMb} MB`);
  form = replace(form, 'max="2026"', `max="${site.recruitmentYear}"`);
  return renamePrimaryButtons(form);
}

function renamePrimaryButtons(source: string) {
  return source.replace(/(class="btn )(btn-[a-z]+)"/g, (match, prefix: string, tone: string) =>
    tone === 'btn-gold' ? match : prefix + 'btn-primary"');
}

/** Mount the checked-in sample's browser logic on this form only. */
export function applicationScript() {
  let script = section(/<script>\s*([\s\S]*?)<\/script>/, 'form script');
  script = replace(script, section(/(function buildTechQualRadios[\s\S]*?)(?=\nfunction )/, 'licence choices'), '');
  script = replace(script, section(/(  if \(g\.tech\) \{\n    var cats[\s\S]*?)(?=  var showOffice)/,
    'post licence selection'), '  updateTrainingBlocks();\n');
  script = replace(script, section(/(    var tq = techQualVal\(\);[\s\S]*?)(?=    var anyOrg)/,
    'technical qualification eligibility checks'), `    checkTrainingBlocks(incomplete, fails);
    if ($("pcaaHolder").checked) {
      if (!v("pcaaNo")) incomplete.push("PCAA licence number (Step 3)");
      if (!$("pcaaValid").checked) fails.push("Your B1 / B2 / ATC licence must be valid and PCAA-certified.");
      else {
        if (!$("docPcaaPhoto").files.length) incomplete.push("Licence photograph (Step 3)");
        if (!$("docPcaaValid").files.length) incomplete.push("Valid-upto photograph (Step 3)");
      }
    }
`);
  script = replace(script, section(/(function techQualVal[\s\S]*?)(?=function licTypeVal)/, 'licence value reader'), '');
  script = replace(script, 'document.getElementById(id)', 'root.querySelector("#" + id)');
  script = replace(script, 'document.querySelector', 'root.querySelector');
  script = script.replace(/BPS-15 to BPS-(?:04|11)/g, site.postRange);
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
  script = script.replace(/"1BILL-[A-Z]+-"(?= \+ String\()/, 'config.voucherPrefix');
  script = script.replace(/and [A-Z]+ would download all applications/, 'and the agency would download all applications');
  script = replace(script, '"BASIP-2026-" + String(', 'config.applicationPrefix + String(');
  script = replace(script, 'max="2026"', 'max="\' + config.recruitmentYear + \'"');
  script = replace(script, 'v("qualOther") ? v("qualOther") : "Others — specify"', '$("qualOther").value.trim() || "Others — specify"');
  script = replace(script, 'label.innerHTML = "<b>" + txt + "</b>";', 'label.firstElementChild.textContent = txt;');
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
  script = replace(script, 'shown in Step 6.', 'shown in Step 7.');
  script = replace(script, '  if (incomplete.length) {',
    '  if (!selectedTestCenter()) incomplete.push("Test center (Step 5)");\n\n  if (incomplete.length) {');
  script = replace(script, '    + "<b>District / Domicile:</b> "',
    '    + "<b>Test center:</b> " + esc(selectedTestCenter()) + "<br>"\n    + "<b>District / Domicile:</b> "');
  script = replace(script, 'function checkEligibility() {',
    'function checkEligibility() {\n  resetEligibility();');
  script = replace(script, 'function onSubmit() {',
    'function onSubmit() {\n  if (!selectedTestCenter()) { checkEligibility(); return; }');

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
const testCenters = new Set(${JSON.stringify(testCenters)});
const formatNumber = new Intl.NumberFormat('en-PK');
function money(amount) {
  return config.currency + ' ' + formatNumber.format(amount);
}
function htmlMoney(amount) { return esc(money(amount)); }
const licenceBlocksForCategories = ${licenceBlocksForCategories.toString()};
const licenceCategories = ${JSON.stringify(licenceCategories)};
const licenceFields = ${JSON.stringify(licenceFields)};
const trainingDateError = ${trainingDateError.toString()};
const trainingDuration = ${trainingDuration.toString()};

${renamePrimaryButtons(script)}

function selectedTestCenter() {
  const choice = $("testCenter").value;
  return testCenters.has(choice) ? choice : '';
}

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

function requirements() {
  return licenceBlocksForCategories(selectedPosts().map((key) => POSTS[key].licCat), licenceCategories);
}

function trainingInputs(block) {
  return [...block.querySelectorAll('input')];
}

function hasTrainingValue(input) {
  return input.type === 'file' ? !!input.files.length : !!input.value.trim();
}

function updateTrainingBlocks() {
  const { required, shown, either } = requirements();
  show($("licenceAlternatives"), either);
  for (const block of root.querySelectorAll('[data-licence]')) {
    const active = shown.includes(block.dataset.licence);
    const inputs = trainingInputs(block);
    const mandatory = required.includes(block.dataset.licence) || inputs.some(hasTrainingValue);
    show(block, active);
    for (const input of inputs) {
      input.disabled = !active;
      input.required = active && mandatory;
      if (!active) input.value = '';
    }
    if (!active) block.querySelector('[data-training-duration]').textContent = '';
  }
}

function currentTrainingDay() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function syncTrainingDuration(block) {
  const today = currentTrainingDay();
  const from = block.querySelector('[data-field="from"]');
  const to = block.querySelector('[data-field="to"]');
  const limit = Number.isFinite(to.valueAsNumber) ? Math.min(today, to.valueAsNumber) : today;
  from.max = new Date(limit).toISOString().slice(0, 10);
  to.min = from.value;
  to.max = new Date(today).toISOString().slice(0, 10);
  const error = trainingDateError(from.valueAsNumber, to.valueAsNumber, today);
  const duration = trainingDuration(from.valueAsNumber, to.valueAsNumber);
  block.querySelector('[data-training-duration]').textContent = error === 'future-start' ?
    'Enter a From date of today or earlier.' : error === 'date-order' ?
      'Enter a To date on or after the From date.' : duration ? 'Duration: ' + duration : '';
}

function checkTrainingBlocks(incomplete, fails) {
  const { required, shown, either } = requirements();
  const blocks = [...root.querySelectorAll('[data-licence]')].filter((block) => shown.includes(block.dataset.licence));
  const emptyAlternatives = either && !blocks.some((block) => block.dataset.licence !== 'ATC' && trainingInputs(block).some(hasTrainingValue));
  for (const block of blocks) {
    const category = block.dataset.licence;
    const inputs = trainingInputs(block);
    if (!required.includes(category) && !inputs.some(hasTrainingValue) && !(emptyAlternatives && category === 'B1')) continue;
    for (const input of inputs) {
      if (!hasTrainingValue(input)) incomplete.push(category + ': ' + licenceFields[input.dataset.field]);
    }
    const from = block.querySelector('[data-field="from"]');
    const to = block.querySelector('[data-field="to"]');
    const today = currentTrainingDay();
    if (from.value && v("dob") && from.value <= v("dob")) fails.push(category + ': Training from date must be after the date of birth.');
    if (from.valueAsNumber > today || to.valueAsNumber > today) fails.push(category + ': Training dates must be today or earlier (Step 3).');
    if (from.valueAsNumber > to.valueAsNumber) fails.push(category + ': Training to date must be on or after the from date (Step 3).');
  }
}

form.addEventListener('change', (event) => {
  const input = event.target;
  if (!input.matches('.post-chk') || input.checked) return;
  const { shown } = requirements();
  const losesDetails = [...root.querySelectorAll('[data-licence]:not(.hidden)')]
    .some((block) => !shown.includes(block.dataset.licence) && trainingInputs(block).some(hasTrainingValue));
  if (losesDetails && !window.confirm('Changing the selected posts will remove details that no longer apply. Continue?')) input.checked = true;
}, true);
for (const eventName of ['input', 'change']) {
  form.addEventListener(eventName, (event) => {
    const block = event.target.closest('[data-licence]');
    if (!block) return;
    updateTrainingBlocks();
    syncTrainingDuration(block);
  });
}
for (const block of root.querySelectorAll('[data-licence]')) syncTrainingDuration(block);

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
