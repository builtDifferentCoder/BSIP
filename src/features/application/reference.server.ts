import 'server-only';

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMoney, site } from '@/config/site';
import { blockedPostLicence } from './post-licences';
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
  form = replace(form, section(/( *<div id="techQualSpecWrap"[^\n]*\n)/, 'speciality field'), '');
  form = replace(form, section(
    /(      <label for="techTrainInst">[\s\S]*?)(?=\n\n      <h3>PCAA Licence)/,
    'technical qualification fields',
  ), `      <div id="techTraining" class="hidden">
        <label for="techTrainInst">Name of training institute <span class="req" aria-hidden="true">*</span></label>
        <input id="techTrainInst" type="text" placeholder="Name of the training institute" required disabled>
        <label for="techSupervisor">Name of supervisor <span class="req" aria-hidden="true">*</span></label>
        <input id="techSupervisor" type="text" required disabled>
        <div class="filebox">
          <label for="docTechQual">Technical qualification certificate <span class="req" aria-hidden="true">*</span></label>
          <input id="docTechQual" type="file" accept=".jpg,.jpeg,.png,.pdf" required disabled>
        </div>
        <div class="row2">
          <div>
            <label for="techTrainingFrom">From <span class="req" aria-hidden="true">*</span></label>
            <input id="techTrainingFrom" type="date" aria-describedby="techTrainingDuration" required disabled>
          </div>
          <div>
            <label for="techTrainingTo">To <span class="req" aria-hidden="true">*</span></label>
            <input id="techTrainingTo" type="date" aria-describedby="techTrainingDuration" required disabled>
          </div>
        </div>
        <p id="techTrainingDuration" class="muted" aria-live="polite"></p>
      </div>`);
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
  form = replace(form, '<div id="postChecks"></div>',
    '<div id="postChecks"></div>\n    <div role="status"><div id="postLicenceNote" class="notebox hidden"></div></div>');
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
  return form;
}

/** Mount the checked-in sample's browser logic on this form only. */
export function applicationScript() {
  let script = section(/<script>\s*([\s\S]*?)<\/script>/, 'form script');
  script = replace(script, 'document.getElementById(id)', 'root.querySelector("#" + id)');
  script = replace(script, 'document.querySelector', 'root.querySelector');
  script = replace(script, section(
    /(    inp\.addEventListener\("change", function\(\) \{\n      var v = techQualVal\(\);\n      show\(\$\("techQualSpecWrap"\)[^\n]*\n    \}\);\n)/,
    'speciality toggle',
  ), '');
  script = replace(script, section(
    /(      if \(\(tq === "Equivalent" \|\| tq === "Others"\)[\s\S]*?)(?=      if \(\$\("pcaaHolder"\)\.checked\))/,
    'technical qualification eligibility checks',
  ), `      if (!v("techTrainInst")) incomplete.push("Name of training institute (Step 3)");
      if (!v("techSupervisor")) incomplete.push("Name of supervisor (Step 3)");
      if (!$("docTechQual").files.length) incomplete.push("Technical qualification certificate (Step 3)");
      if (!v("techTrainingFrom")) incomplete.push("Training from date (Step 3)");
      if (!v("techTrainingTo")) incomplete.push("Training to date (Step 3)");
      var dateError = trainingDateError($("techTrainingFrom").valueAsNumber, $("techTrainingTo").valueAsNumber, currentTrainingDay());
      if (dateError === "future-start") {
        fails.push("Training from date must be today or earlier (Step 3).");
      } else if (dateError === "date-order") {
        fails.push("Training to date must be on or after the from date (Step 3).");
      }
`);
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
  script = replace(script, 'and ETTA would download all applications', 'and the agency would download all applications');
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
  script = replace(script, 'shown in Step 6.', 'shown in Step 7.');
  script = replace(script, '  if (incomplete.length) {',
    '  if (!selectedTestCenter()) incomplete.push("Test center (Step 5)");\n\n  if (incomplete.length) {');
  script = replace(script, '    + "<b>District / Domicile:</b> "',
    '    + "<b>Test center:</b> " + esc(selectedTestCenter()) + "<br>"\n    + "<b>District / Domicile:</b> "');
  script = replace(script, 'function checkEligibility() {',
    'function checkEligibility() {\n  if (rejectPostLicenceConflict()) return;\n  resetEligibility();');
  script = replace(script, 'function onSubmit() {',
    'function onSubmit() {\n  if (rejectPostLicenceConflict()) return;\n  if (!selectedTestCenter()) { checkEligibility(); return; }');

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
const blockedPostLicence = ${blockedPostLicence.toString()};
const trainingDateError = ${trainingDateError.toString()};
const trainingDuration = ${trainingDuration.toString()};

${script}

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

function postLicenceRestriction() {
  return blockedPostLicence(selectedPosts().map((key) => POSTS[key].licCat));
}

const postLicenceConflict = 'B1-only and B2-only posts cannot be selected together. Untick all posts from one of those licence categories in Step 2.';

function syncPostLicenceOptions() {
  const restriction = postLicenceRestriction();
  const note = $("postLicenceNote");
  for (const checkbox of root.querySelectorAll('#postChecks .post-chk')) {
    checkbox.disabled = Boolean(restriction && POSTS[checkbox.value].licCat === restriction);
    if (checkbox.disabled) checkbox.setAttribute('aria-describedby', note.id);
    else checkbox.removeAttribute('aria-describedby');
  }

  show(note, Boolean(restriction));
  if (restriction === 'conflict') note.textContent = postLicenceConflict;
  else if (restriction) note.textContent = restriction + '-only posts are unavailable with the current selection. B1/B2 posts are still available.';
  else note.textContent = '';
}

function rejectPostLicenceConflict() {
  if (postLicenceRestriction() !== 'conflict') return false;
  resetEligibility();
  syncPostLicenceOptions();
  $("resultBox").innerHTML = '<div class="result no"><h3>Choose compatible posts</h3><p>' + postLicenceConflict + '</p></div>';
  return true;
}

const form = $("appForm");
form.addEventListener('submit', (event) => event.preventDefault());

const training = $("techTraining");
const trainingFrom = $("techTrainingFrom");
const trainingTo = $("techTrainingTo");

function currentTrainingDay() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function syncTrainingDuration() {
  const today = currentTrainingDay();
  const from = trainingFrom.valueAsNumber;
  const to = trainingTo.valueAsNumber;
  const latestStart = Number.isFinite(to) ? Math.min(today, to) : today;
  trainingFrom.max = new Date(latestStart).toISOString().slice(0, 10);
  trainingTo.min = trainingFrom.value;
  const error = trainingDateError(from, to, today);
  trainingFrom.setAttribute('aria-invalid', String(Boolean(error)));
  trainingTo.setAttribute('aria-invalid', String(error === 'date-order'));

  let message = '';
  if (error === 'future-start') message = 'Enter a From date of today or earlier.';
  else if (error === 'date-order') message = 'Enter a To date on or after the From date.';
  else {
    const duration = trainingDuration(from, to);
    if (duration) message = 'Duration: ' + duration;
  }
  $("techTrainingDuration").textContent = message;
}

form.addEventListener('change', (event) => {
  if (event.target.matches('.post-chk')) syncPostLicenceOptions();
  if (!event.target.matches('.post-chk, input[name="techQual"]')) return;
  const qualification = techQualVal();
  const visible = !$("techBlock").classList.contains("hidden") && qualification && qualification !== "None";
  show(training, Boolean(visible));
  for (const input of training.querySelectorAll('input')) input.disabled = !visible;
});
for (const date of [trainingFrom, trainingTo]) {
  date.addEventListener('focus', syncTrainingDuration);
  date.addEventListener('input', syncTrainingDuration);
  date.addEventListener('change', syncTrainingDuration);
}
syncTrainingDuration();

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
