import 'server-only';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoney, site } from '@/config/site';
import { licenceStreams } from './data/post-streams';
import { termsFor } from './data/terms';
import { technicalQualifications } from './logic/derive';
import { testCenters, testCentreLabel } from './test-centers';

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
  form = replace(form, '<label for="email">Email (optional)</label>', '<label for="email">Email <span class="req">*</span></label>');
  form = replace(form, '<input id="email" type="email"', '<input id="email" type="email" required');
  form = replace(form, '<div class="terms">', '<div class="terms" tabindex="0">');
  form = replace(form, '<div id="resultBox"></div>', '<div id="resultBox" aria-live="polite"></div>');
  form = replace(form, '<div id="successBox"></div>', '<div id="successBox" aria-live="polite"></div>');
  form = replace(form, 'PCAA licence number <span', 'Licence number <span');
  form = replace(form, 'placeholder="e.g. PCAA-B1-12345"', 'placeholder="e.g. B1-12345"');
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
  const declaration = termsFor();
  form = form.replace(/<div class="terms" tabindex="0">[\s\S]*?<\/div>/, () =>
    '<div class="terms" tabindex="0"><b>TERMS &amp; CONDITIONS</b><ol>' +
    declaration.terms.map((term) => '<li>' + escapeHtml(term) + '</li>').join('') +
    '</ol><b>Note:-</b><ol>' +
    declaration.notes.map((note) => '<li>' + escapeHtml(note) + '</li>').join('') + '</ol>' + declaration.sections.map(({ heading, paragraphs }) =>
      '<section><b>' + escapeHtml(heading) + '</b>' + paragraphs.map((paragraph) => '<p>' + escapeHtml(paragraph) + '</p>').join('') + '</section>'
    ).join('') + '</div>');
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
    'post licence selection'), '  updateTechnicalQualification(keys);\n');
  script = replace(script, section(/(    var tq = techQualVal\(\);[\s\S]*?)(?=    var anyOrg)/,
    'technical qualification eligibility checks'), `    var tq = techQualVal();
    for (const key of keys) {
      if (POSTS[key].licCat === 'B1/B2' && !selectedStreams(key).length) {
        incomplete.push('Select B1, B2 or both for ' + POSTS[key].label);
      }
    }
    if (!tq) incomplete.push("Technical qualification (Step 3)");
    if (tq === "None") warns.push("You selected 'None' for technical qualification — your application will be accepted, but you will be automatically rejected for the examination test (as per the specification).");
    if (tq && tq !== "None") {
      if (specifiedQualification(tq) && !v("techQualSpec")) incomplete.push("Please specify (speciality in aircraft maintenance)");
      if (!$("docTechQual").files.length) incomplete.push("Technical qualification certificate (Step 3)");
      for (const key of keys) {
        const post = POSTS[key], category = post.licCat;
        const required = category === 'B1/B2' ? selectedStreams(key) : [category];
        if (category && category !== 'ATC' && required.length && !specifiedQualification(tq) && !required.includes(tq)) {
          fails.push("The post " + post.label + " requires a " + required.join(' or ') + " licence (yours: " + tq + ").");
        }
      }
    }
    if ($("pcaaHolder").checked) {
      if (!v("pcaaNo")) incomplete.push("Licence number (Step 3)");
      if (!$("pcaaValid").checked) fails.push("Your B1 / B2 / ATC licence must be valid and PCAA-certified.");
      else {
        if (!$("pcaaPhoto").files.length) incomplete.push("Licence photograph (Step 3)");
        if (!$("pcaaValid").files.length) incomplete.push("Valid-upto photograph (Step 3)");
      }
    }
`);
  script = script.replace(/p\.licCat \? (['"]) &nbsp;\|&nbsp; Licence: /g, 'p.licCat && p.licCat !== "B1/B2" ? $1 &nbsp;|&nbsp; ');
  script = replace(script, '  return div;\n}\nfunction buildPostChecks()', '  return withStreamChoices(div, k, p);\n}\nfunction buildPostChecks()');
  script = replace(script, '  if (!v("mobile"))', '  if (!v("email")) incomplete.push("Email");\n  else if (! $("email").validity.valid) fails.push("Enter a valid email address.");\n  if (!v("mobile"))');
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
const technicalQualifications = ${JSON.stringify(technicalQualifications)};
const streamOptions = ${JSON.stringify(licenceStreams)};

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

function specifiedQualification(choice) {
  return choice === 'Equivalent/Military' || choice === 'Others';
}

function selectedStreams(key) {
  return [...root.querySelectorAll('[data-post-streams="' + key + '"] input:checked')].map((input) => input.value);
}

function withStreamChoices(row, key, post) {
  if (post.licCat !== 'B1/B2') return row;
  const group = document.createElement('div');
  group.className = 'checkline ml-[24px]';
  group.dataset.postStreams = key;
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Licence streams for ' + post.label);
  const postInput = row.querySelector('.post-chk');
  for (const stream of streamOptions) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = stream;
    input.disabled = !postInput.checked;
    label.append(input, ' ' + stream);
    group.append(label);
  }
  postInput.addEventListener('change', () => {
    group.querySelectorAll('input').forEach((input) => {
      input.disabled = !postInput.checked;
      if (input.disabled) input.checked = false;
    });
  });
  group.addEventListener('change', () => {
    resetEligibility();
    updateTechnicalQualification(selectedPosts());
  });
  const block = document.createElement('div');
  block.append(row, group);
  return block;
}

function updateTechnicalQualification(keys) {
  const categories = [...new Set(keys.map((key) => POSTS[key].licCat === 'B1/B2' ?
    selectedStreams(key).join(' or ') || 'B1/B2' : POSTS[key].licCat).filter(Boolean))];
  $("techQualHint").textContent = 'Your selected technical post(s) require: ' + categories.join(' / ') + '.';
}

function syncTechnicalQualification() {
  const choice = techQualVal();
  const specified = specifiedQualification(choice);
  show($("techQualSpecWrap"), specified);
  $("techQualSpec").required = specified;
  if (!specified) $("techQualSpec").value = '';
  const certificate = $("docTechQual");
  show(certificate.closest('.filebox'), choice !== 'None');
  certificate.required = choice !== 'None';
  if (choice === 'None') certificate.value = '';
}

for (const choice of technicalQualifications) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'techQual';
  input.value = choice;
  input.required = true;
  label.append(input, ' ' + choice);
  $("techQualRadios").append(label);
  input.addEventListener('change', syncTechnicalQualification);
}
syncTechnicalQualification();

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
