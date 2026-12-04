# Approved BASIP sample design

The `<style>` block in [BASIP Online Application Form SAMPLE v10](reference/BASIP_Online_Application_Form_SAMPLE_v10.html) defines the visual design. Its complete component specification is below. The portal uses the same native browser control styles and system fonts. Tailwind provides utilities without Preflight, which would reset the reference typography and spacing.

```css
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, "Segoe UI", Arial, sans-serif; background: #eef1f6; color: #222; }
.wrap { max-width: 760px; margin: 0 auto; padding: 0 12px 40px; }
header { background: #1F3B73; color: #fff; padding: 18px 14px 14px; text-align: center; }
header .gold { color: #D4AF37; font-weight: 700; letter-spacing: 1px; font-size: 13px; }
header h1 { margin: 6px 0 2px; font-size: 21px; }
header p { margin: 2px 0; font-size: 13px; opacity: .92; }
.samplebar { background: #fff3cd; color: #7a5b00; text-align: center; font-size: 13px; padding: 8px 10px; border-bottom: 1px solid #e6c65a; }
.card { background: #fff; border-radius: 10px; padding: 16px; margin-top: 14px; box-shadow: 0 1px 4px rgba(0,0,0,.08); }
.card h2 { margin: 0 0 4px; font-size: 17px; color: #1F3B73; border-bottom: 2px solid #D4AF37; padding-bottom: 6px; }
.card h2 .step { background: #1F3B73; color: #fff; border-radius: 50%; display: inline-block; width: 24px; height: 24px; line-height: 24px; text-align: center; font-size: 13px; margin-right: 6px; }
.card h3 { margin: 16px 0 4px; font-size: 15px; color: #1F3B73; }
.hint { font-size: 13px; color: #555; margin: 6px 0 10px; }
label { display: block; font-size: 13px; font-weight: 600; margin: 10px 0 3px; }
.req { color: #c00; }
input, select, textarea { width: 100%; padding: 9px 10px; font-size: 15px; border: 1px solid #bbb; border-radius: 6px; background: #fff; }
input:focus, select:focus, textarea:focus { outline: 2px solid #D4AF37; border-color: #1F3B73; }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.row3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
@media (max-width: 520px) { .row2, .row3 { grid-template-columns: 1fr; } }
table.acad { width: 100%; border-collapse: collapse; margin-top: 8px; }
table.acad th, table.acad td { border: 1px solid #ccc; padding: 5px; font-size: 13px; }
table.acad th { background: #1F3B73; color: #fff; font-size: 12px; }
table.acad input, table.acad select { padding: 6px; font-size: 13px; border: 1px solid #ddd; }
table.acad input[readonly] { background: #f2f2f2; }
.reqbox { background: #f4f7fc; border: 1px solid #c8d4ea; border-radius: 8px; padding: 12px; margin-top: 10px; font-size: 14px; }
.reqbox b { color: #1F3B73; }
.reqbox ul { margin: 6px 0 0; padding-left: 18px; }
.reqbox li { margin: 3px 0; }
.notebox { background: #fff8e1; border: 1px solid #e6c65a; border-radius: 8px; padding: 10px 12px; margin-top: 10px; font-size: 13px; }
.hidden { display: none !important; }
.btn { display: block; width: 100%; padding: 13px; font-size: 16px; font-weight: 700; border: none; border-radius: 8px; cursor: pointer; margin-top: 12px; }
.btn-navy { background: #1F3B73; color: #fff; }
.btn-gold { background: #D4AF37; color: #1F3B73; }
.btn:disabled { opacity: .45; cursor: not-allowed; }
.result { border-radius: 8px; padding: 14px; margin-top: 12px; font-size: 15px; }
.result.ok { background: #e6f4ea; border: 2px solid #2e7d32; color: #1b5e20; }
.result.no { background: #fdecea; border: 2px solid #b3261e; color: #7a1a14; }
.result.warn { background: #fff3cd; border: 2px solid #b58900; color: #6d4c00; }
.result h3 { margin: 0 0 6px; }
.result ul { margin: 6px 0 0; padding-left: 20px; }
.paybox { background: #f4f7fc; border: 2px solid #1F3B73; border-radius: 8px; padding: 14px; margin-top: 12px; }
.paybox .fee { font-size: 22px; font-weight: 800; color: #1F3B73; }
.voucher { font-family: monospace; font-size: 16px; background: #fff; border: 1px dashed #1F3B73; padding: 8px; border-radius: 6px; text-align: center; margin: 8px 0; }
.terms { background: #fafafa; border: 1px solid #ddd; border-radius: 8px; padding: 12px; font-size: 13px; max-height: 190px; overflow-y: auto; margin-top: 8px; }
.terms li { margin: 4px 0; }
.checkline { display: flex; gap: 8px; align-items: flex-start; margin-top: 10px; font-size: 14px; }
.checkline input { width: auto; margin-top: 3px; }
.post-chk-row { border-bottom: 1px solid #eee; padding: 3px 0; }
.post-chk-row span { font-weight: 400; }
.post-chk-row input { width: 18px; height: 18px; }
#captionBar { position: fixed; left: 0; right: 0; bottom: 0; background: #1F3B73; color: #fff; font-size: 17px; font-weight: 700; text-align: center; padding: 10px 8px; z-index: 9999; display: none; }
.success { background: #e6f4ea; border: 2px solid #2e7d32; border-radius: 10px; padding: 18px; margin-top: 14px; text-align: center; }
.success h2 { color: #1b5e20; margin: 0 0 6px; }
.success .appno { font-size: 20px; font-weight: 800; font-family: monospace; }
.filebox { border: 1px dashed #999; border-radius: 8px; padding: 10px; margin-top: 8px; }
.filebox label { margin-top: 0; }
.muted { font-size: 12px; color: #666; }
.orgblock { border: 1px solid #c8d4ea; border-radius: 8px; padding: 12px; margin-top: 10px; background: #fbfcfe; }
.orgblock h4 { margin: 0 0 4px; font-size: 14px; color: #1F3B73; }
.radioline label { display: inline-block; font-weight: 400; margin: 4px 12px 4px 0; }
.radioline input { width: auto; }
footer { text-align: center; font-size: 12px; color: #666; margin-top: 18px; }
```

## Shared pages

- Render the reference header and 760px wrap on the home, application, style guide and account pages. Use configured recruitment details and footer copy. Display the yellow notice under the header when `NEXT_PUBLIC_NOTICE_TEXT` has content. The notice is rendered as text. Use `NEXT_PUBLIC_NOTICE_TITLE` for the optional bold opening.
- The home page puts its recruitment facts and account actions in a reference card. The style guide uses reference cards to demonstrate native controls, buttons, requirement and result boxes, tables, payment and success.
- Reserve the browser’s native scrollbar gutter so short pages share the long reference form’s centered content alignment. Navigation links styled as buttons use the native button’s Arial text face and centered label.
- The application renders five numbered cards on separate routes. Use a muted progress row, bold navy and gold underline for the current step, and tick marks for completed steps. Review groups use the sample's requirement boxes.
- The Technical Qualification section uses the revised fields in [the form specification](form-spec.md#technical-qualification). Use the sample's labels, inputs, file box and two-column date row. Show the duration beneath the dates in the sample's muted text style.
- Save actions use the sample’s navy full-width button and a muted status line. Use the sample’s disabled controls and muted text for locked fields.
- The signed-in header adds the user’s full name and a gold “Log out” link at the top right in a 13px line. On phones this sits above the agency line, right-aligned. Use an accessible native dialog with a sample card and result box for the unsaved-changes confirmation.
- The voucher preview and receipt use the sample card, table, button, file box and result styles. The preview and PDF use the same section order and split long post lists into two columns. The A4 PDF includes a candidate copy and a bank copy.
- For Log in and Create account, center one reference card with `max-width: 420px`. Use a card `h2`, sample labels and inputs, a full-width navy action, and a muted account link. Candidate signup places CNIC and mobile number between full name and email. Candidate login uses the CNIC field and password. Show the read-only, formatted CNIC with the sample’s muted note in Personal Information.
- The reference's `#captionBar` is permanently hidden and has no portal element.

## Accessibility

Keep the reference gold 2px focus outline visible on every interactive element. Apply the reference navy focus border to native fields. Associate every field with its label or an accessible name. Identify errors in text using the reference warning/error boxes.

## Admin pages

Reuse the sample header, cards, tables, buttons and result boxes. Admin pages can use a wrap up to 1200px for tables and charts.

## Charts

Use the sample navy with gold hover and neutral grid lines. Each dashboard card gets its own row. At desktop widths, align each bar chart and its exact-value table side by side. Stack them on smaller screens. Keep the registration chart and its table stacked at every width. Status charts and badges share the same status colors.

The Unverified tab uses the sample table and shows View receipt, Approve and Reject on each row. View receipt opens a receipt dialog. Selecting the candidate opens the full application. Both dialogs restore focus to their opener. Other tabs retain their table and tile views.
