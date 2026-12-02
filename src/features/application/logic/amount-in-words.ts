const small = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const scales = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];

function belowThousand(value: number): string {
  if (value < 20) return small[value];
  if (value < 100) {
    const remainder = value % 10;
    return tens[Math.floor(value / 10)] + (remainder ? `-${small[remainder]}` : '');
  }
  const remainder = value % 100;
  return `${small[Math.floor(value / 100)]} hundred${remainder ? ` ${belowThousand(remainder)}` : ''}`;
}

export function amountInWords(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new RangeError('Enter a non-negative whole rupee amount.');
  const chunks: string[] = [];
  let value = amount;
  for (let index = 0; value > 0; index++, value = Math.floor(value / 1000)) {
    const part = value % 1000;
    if (part) chunks.unshift([belowThousand(part), scales[index]].filter(Boolean).join(' '));
  }
  const words = chunks.join(' ') || small[0];
  return `${words[0].toUpperCase()}${words.slice(1)} ${amount === 1 ? 'rupee' : 'rupees'} only`;
}
