/**
 * Bank alert parser
 * -----------------
 * Turns one bank SMS or alert email (Indian banks: Axis, ICICI, SBI, HDFC, plus
 * the common shapes others use) into a ledger line: amount, merchant, bank,
 * card or account, last digits and date. Pure: no database.
 *
 * Kinds it reads: expense, income, payment (a card bill), refund (money back:
 * a refund, reversal or cashback, kept apart from income so it can reduce the
 * spending it undoes) and withdrawal (cash taken out at an ATM: money moving
 * from the bank to the owner's cash, not spending).
 *
 * It is deliberately forgiving and deliberately cautious:
 *  - OTPs, upcoming debits (mandates, "will be debited"), dues, statements,
 *    declined or failed transactions and offers return null: they are not
 *    spending. A statement's bill is read separately by parseStatement.
 *  - A card bill being paid is kind "payment", from either side: the card's
 *    "payment received" alert, or the bank's debit to a card ("SBI CARD", CRED).
 *  - ATM and cash-withdrawal wording ("withdrawn at ATM", "ATM WDL", "NFS/ATM",
 *    "ATW", "cash withdrawal") is kind "withdrawal", from the bank account.
 *  - A message that names an amount but no merchant still parses (merchant "").
 *  - Anything it cannot read returns null; the inbox then shows the raw text.
 *
 * The capture inbox stores raw text, so improving these patterns re-reads
 * every alert already collected.
 */

export type BankKey = 'axis' | 'icici' | 'sbi' | 'hdfc' | 'kotak'

export interface ParsedAlert {
  /**
   * "payment" is a card bill being paid. The card's own alert ("payment
   * received on your credit card") has instrument "card"; the bank's alert
   * for the same money ("debited … trf to SBI CARD") has instrument "account".
   */
  kind: 'expense' | 'income' | 'payment' | 'refund' | 'withdrawal'
  /** Paise. */
  amount: number
  /** Payee or payer as written in the alert ("" when the alert names none). */
  merchant: string
  bank: BankKey | null
  instrument: 'card' | 'account'
  /** Last 3 or 4 digits of the card or account, when the alert gives them. */
  last4: string | null
  /** ISO date (YYYY-MM-DD) when the alert gives one. */
  date: string | null
  /** The account's balance after this transaction, when the alert states it (paise). */
  balance: number | null
  /** A card's available limit after this transaction, when the alert states it (paise). */
  availableLimit: number | null
  /** On a bank-side card payment: the bank whose card was paid, when the payee names it ("SBI CARD" → sbi). */
  cardBank?: BankKey | null
}

const NOT_SPENDING = new RegExp(
  [
    '\\bOTP\\b',
    'one[- ]time password',
    'verification code',
    'will be (?:debited|charged|deducted|auto[- ]?debited)',
    '\\bis due\\b',
    '\\bdue (?:date|on|by)\\b',
    'minimum (?:amount )?due',
    'total (?:amount )?due',
    'statement (?:is |has been )?generated',
    'e-?statement',
    '\\bdeclined\\b',
    '\\bfailed\\b',
    'unsuccessful',
    'could not be processed',
    'insufficient',
    'pre-?approved',
    '\\bapply now\\b',
    'reward points?',
    '\\bmandate\\b.{0,40}(?:created|registered|set up)',
    // Promotions: they mention money but nothing moved.
    '\\beligible\\b',
    'congratulations',
    'limited period',
    'offer valid',
    '\\bapply (?:now|today|here)\\b',
    '\\bloan (?:of|up ?to|upto)\\b',
    '\\blakhs?\\b',
    '\\bwin\\b',
    '\\blucky\\b',
    '\\bKYC\\b',
  ].join('|'),
  'i',
)

/** Money back: always a refund, whatever else the alert says. */
const REFUND_WORDS = /\b(?:refund(?:ed)?|revers(?:ed|al)|cashback)\b/i
/** The action words that decide the direction; the first one in the alert wins. */
const DEBIT_VERB =
  /\b(?:debited|debit(?!\s*card)|spent|paid|sent|withdrawn|withdrawal|purchase|deducted|charged)\b/i
const CREDIT_VERB = /\b(?:credited|credit(?!\s*card|\s*limit)|received|deposited)\b/i
/** Weaker signs of spending, used only when no action word is present. */
const DEBIT_HINT = /\b(?:txn|transaction|auto-?debit|NACH|ECS|EMI|POS|ATM\s*-?WDL|ATW)\b/i
/** Cash taken out of a bank at an ATM: "withdrawn at ATM", "ATM WDL", "NFS/ATM", "ATW", "cash withdrawal". */
const ATM_WORDS = /\bATM\b|\bATW\b|\bNFS\b|\bcash\s*(?:withdrawal|wdl)\b/i
/** Every word that can mean money moved: an unreadable alert with one of these still reaches the inbox. */
const MONEY_WORDS = new RegExp(
  `${DEBIT_VERB.source}|${CREDIT_VERB.source}|${DEBIT_HINT.source}|${REFUND_WORDS.source}`,
  'i',
)

/** A card's own alert that its bill was paid: "We have received payment of Rs.20,000 towards your SBI Credit Card". */
const CARD_PAYMENT_RECEIVED = new RegExp(
  [
    '\\bpayment\\b.{0,60}?\\b(?:received|credited|realised|realized|posted|successful(?:ly)?)\\b',
    '\\breceived (?:a |your |the )?payment\\b',
    'thank you for (?:the |your |making (?:the |a )?)?payment',
  ].join('|'),
  'i',
)
const CARD_WORD = /\b(?:credit|debit)?\s*card\b/i
/** A payee that is a credit card or a card-bill service: "SBI CARD", "CRED", "HDFC CC BILL". */
const CARD_PAYEE = /\bcards?\b|\bcred(?:club)?\b|\bcc\b/i
/** Spelled out in a bank's debit alert: "…towards credit card bill payment". */
const CARD_BILL_PHRASE = /\b(?:credit ?card|cc)\s+(?:bill\s*)?(?:payment|bill)\b/i

function direction(text: string): 'expense' | 'income' | 'refund' | null {
  if (REFUND_WORDS.test(text)) return 'refund'
  const debit = text.search(DEBIT_VERB)
  const credit = text.search(CREDIT_VERB)
  if (debit >= 0 && (credit < 0 || debit < credit)) return 'expense'
  if (credit >= 0) return 'income'
  return DEBIT_HINT.test(text) ? 'expense' : null
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function toPaise(raw: string): number | null {
  const value = Number(raw.replace(/,/g, ''))
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null
}

const ACTION = '(?:debited|credited|spent|paid|sent|deducted|withdrawn|received|charged)'

/** An amount in another currency: "USD 12.50", "$12.50", "12.50 USD". */
const CODES =
  'USD|EUR|GBP|AED|SGD|THB|VND|LKR|IDR|MYR|JPY|AUD|NZD|CAD|CHF|HKD|KRW|CNY|TWD|PHP|KHR|LAK|MMK|NPR|BDT|BTN|MVR|MUR|SAR|QAR|OMR|KWD|BHD|TRY|ZAR|KES|EGP|RUB|SEK|NOK|DKK'
const FOREIGN = new RegExp(`(?:\\b(?:${CODES})|[$€£])\\s*\\d|\\d\\s*(?:${CODES})\\b`)
/** Rupee figures in an alert that are not what was paid. */
const NOT_PAID =
  /\b(?:limit|lmt|bal(?:ance)?|fees?|mark-?up|charges?)\b[\s.:-]*(?:of\s*|is\s*)?(?:INR|Rs\.?|₹)\s*[\d,]+(?:\.\d{1,2})?/gi

function findAmount(text: string): number | null {
  // Paid in another currency: only a rupee amount the bank gives counts. Without one the alert
  // can't be read and waits, so 12.50 dollars is never logged as rupees.
  if (FOREIGN.test(text)) {
    const rupees = text
      .replace(NOT_PAID, ' ')
      .match(/(?:\bINR|\bRs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i)
    return rupees ? toPaise(rupees[1]!) : null
  }
  const withCurrency = text.match(/(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i)
  if (withCurrency) return toPaise(withCurrency[1]!)
  // A bare amount right after the action word: "debited by 120.0" (SBI), "debited 20,000".
  const after = text.match(
    new RegExp(`\\b${ACTION}\\s+(?:by|for|with|of)?\\s*([\\d,]+(?:\\.\\d{1,2})?)\\b`, 'i'),
  )
  if (after) return toPaise(after[1]!)
  // …or right before it: "20,000 debited", "500.00 has been credited".
  const before = text.match(
    new RegExp(
      `(?<![Xx*\\d])([\\d,]*\\d(?:\\.\\d{1,2})?)\\s*(?:\\/-)?\\s*(?:has been |is |was |is being )?${ACTION}\\b`,
      'i',
    ),
  )
  return before ? toPaise(before[1]!) : null
}

function moneyAfter(text: string, label: RegExp): number | null {
  const match = text.match(
    new RegExp(
      `${label.source}[\\s.:-]*(?:is\\s*)?(?:INR|Rs\\.?|₹)?\\s*([\\d,]+(?:\\.\\d{1,2})?)`,
      'i',
    ),
  )
  return match ? toPaise(match[1]!) : null
}

/** "Avl Bal INR 82,000", "Available Balance: Rs.1,234.50", "Bal:INR 500". */
function findBalance(text: string): number | null {
  return moneyAfter(
    text,
    /\b(?:avl\.?\s*|avail(?:able)?\s*|a\/c\s*|clear\s*|closing\s*)?bal(?:ance)?\b/,
  )
}

/** "Avl Limit: INR 4,12,345", "Available credit limit Rs 50,000", "Avl Lmt". */
function findLimit(text: string): number | null {
  return moneyAfter(text, /\b(?:avl\.?|avail(?:able)?)\s*(?:credit\s*)?(?:limit|lmt)\b/)
}

function findBank(text: string, sender: string): BankKey | null {
  const hay = `${sender} ${text}`
  if (/axis/i.test(hay)) return 'axis'
  if (/icici/i.test(hay)) return 'icici'
  if (/\bSBI|state bank/i.test(hay) || /SBI/i.test(sender)) return 'sbi'
  if (/hdfc/i.test(hay)) return 'hdfc'
  if (/kotak/i.test(hay)) return 'kotak'
  return null
}

function findLast4(text: string): string | null {
  const match =
    text.match(/ending(?:\s+(?:with|in))?\s*(\d{3,4})\b/i) ??
    text.match(/(?:a\/?c|acct|account|card)(?:\s*no\.?)?[\s:.-]*[Xx*]+\s*(\d{3,4})\b/i) ??
    text.match(/\b[Xx*]{1,}(\d{3,4})\b/)
  return match ? match[1]! : null
}

function isoFrom(day: number, month: number, year: number): string | null {
  if (year < 100) year += 2000
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function findDate(text: string): string | null {
  const named = text.match(
    /\b(\d{1,2})[-/ ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/ ,]*(\d{2,4})\b/i,
  )
  if (named)
    return isoFrom(Number(named[1]), MONTHS.indexOf(named[2]!.toLowerCase()) + 1, Number(named[3]))
  const numeric = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/)
  if (numeric) return isoFrom(Number(numeric[1]), Number(numeric[2]), Number(numeric[3]))
  return null
}

/** Words that end a merchant name in an alert. */
const STOP =
  '(?=\\s+(?:on|via|for|using|with|ref(?:no)?|ref\\.?\\s*no|upi|avl|avbl|bal|if|not|call|txn|dated|has|have|was|is)\\b|[.,;(](?:\\s|$)|[,;(]|\\s{2,}|\\n|$)'

const MERCHANT_PATTERNS: RegExp[] = [
  // Axis UPI line: "UPI/P2M/431234567890/SWIGGY".
  /UPI\/(?:P2[MA]|CR|DR)\/\d+\/([^/\n]+)/i,
  // ICICI account debit: "...on 07-Nov-26; ZOMATO LTD credited."
  /;\s*([^;.\n]+?)\s+credited\b/i,
  // Axis card: "03-11-26 19:20:11 IST NETFLIX Avl Limit".
  /\bIST\s+([A-Za-z0-9][^\n]*?)\s+Avl/i,
  // A UPI handle, kept whole here and trimmed to its name below.
  /\b(?:to|VPA)\s+(?:VPA\s+)?([\w.-]+@[\w.-]+)/i,
  new RegExp(`\\bat\\s+([A-Za-z0-9][A-Za-z0-9 &'._*-]{1,40}?)${STOP}`, 'i'),
  new RegExp(
    `\\b(?:trf to|transfer(?:red)? to|paid to|sent to|towards|to)\\s+(?:VPA\\s+)?([A-Za-z0-9][A-Za-z0-9@ &'._-]{1,40}?)${STOP}`,
    'i',
  ),
  // "…debited from your account for shaadi.com", "Rs 499 charged for NETFLIX".
  new RegExp(
    `\\bfor\\s+(?!(?:rs|inr|your|a\\/?c|acct|account|the|txn|transaction|upi|ref|card)\\b|₹|\\d)([A-Za-z][A-Za-z0-9 &'._-]{1,40}?)${STOP}`,
    'i',
  ),
  // ICICI card: "... on 06-Nov-26 on AMAZON. Avl Limit".
  /\bon\s+(?!\d)([A-Z][A-Z0-9 &'._*-]{2,40}?)(?=\.\s|\.$|\s+Avl|\s*$)/,
  new RegExp(`\\bfrom\\s+([A-Za-z][A-Za-z0-9 &'._-]{1,40}?)${STOP}`, 'i'),
  new RegExp(`\\bby\\s+([A-Za-z][A-Za-z0-9 &'._/-]{1,40}?)${STOP}`, 'i'),
  /\bInfo:?\s*([^.\n]+)/i,
]

const NOT_A_MERCHANT =
  /^(?:your|the|a\/?c|acct|account|card|you|us|bank|date|rs\.?|inr)\b|a\/c|\bx{2,}\d|^\d/i

function cleanMerchant(raw: string): string {
  let name = raw.trim().replace(/\s+/g, ' ')
  // A UPI handle: keep the part before @ ("swiggy@icici" → "swiggy").
  if (/^[\w.-]+@[\w.-]+$/.test(name)) name = name.split('@')[0]!
  return name.replace(/[\s*_-]+$/, '').slice(0, 40)
}

function findMerchant(text: string): string {
  for (const pattern of MERCHANT_PATTERNS) {
    const match = text.match(pattern)
    if (!match) continue
    const name = cleanMerchant(match[1]!)
    if (name.length >= 2 && !NOT_A_MERCHANT.test(name)) return name
  }
  return ''
}

/** One alert's text (and, for an SMS, its sender id such as "AX-AXISBK") into a ledger line, or null. */
export function parseAlert(text: string, sender = ''): ParsedAlert | null {
  const body = text.replace(/\r/g, '')
  if (!body.trim() || NOT_SPENDING.test(body)) return null
  const amount = findAmount(body)
  if (amount == null) return null
  let kind: ParsedAlert['kind'] | null = direction(body)
  if (!kind) return null
  let merchant = findMerchant(body)
  // The payee is not where the money came from: "debited from A/c X5678 … trf to SBI CARD" is a bank account alert.
  const outsidePayee = merchant ? body.replace(merchant, ' ') : body
  let instrument: ParsedAlert['instrument'] = CARD_WORD.test(outsidePayee) ? 'card' : 'account'
  let cardBank: BankKey | null | undefined

  if (kind === 'expense' && ATM_WORDS.test(body)) {
    // Cash out of the bank. "using card XX1234" is the debit card at the machine, so the bank account is meant.
    kind = 'withdrawal'
    if (!/\bcredit\s*card\b/i.test(body)) instrument = 'account'
  } else if (
    kind === 'expense' &&
    instrument === 'account' &&
    ((merchant && CARD_PAYEE.test(merchant)) || CARD_BILL_PHRASE.test(body))
  ) {
    // The bank's side of paying a card bill.
    kind = 'payment'
    cardBank = merchant ? findBank(merchant, '') : null
  } else if (
    !REFUND_WORDS.test(body) &&
    CARD_WORD.test(body) &&
    CARD_PAYMENT_RECEIVED.test(body) &&
    kind !== 'expense'
  ) {
    // The card's side: its bill was paid.
    kind = 'payment'
    instrument = 'card'
    merchant = ''
  }

  return {
    kind,
    amount,
    merchant,
    bank: findBank(body, sender),
    instrument,
    last4: findLast4(body),
    date: findDate(body),
    balance: findBalance(body),
    availableLimit: findLimit(body),
    ...(cardBank !== undefined ? { cardBank } : {}),
  }
}

export interface ParsedStatement {
  bank: BankKey | null
  last4: string | null
  /** Total amount due on the bill (paise). */
  totalDue: number
  minimumDue: number | null
  /** ISO date the bill is due, when the alert gives it. */
  dueDate: string | null
}

/**
 * A card's "statement generated" alert: what the bank says the bill is.
 * Not spending (parseAlert ignores it), but Arc compares it with its own bill.
 */
export function parseStatement(text: string, sender = ''): ParsedStatement | null {
  const body = text.replace(/\r/g, '')
  // A statement or a due reminder both state the bill; a payment confirmation does not count.
  if (
    !/statement|\bbill\b|\bdue\b/i.test(body) ||
    !CARD_WORD.test(`${body} ${sender}`) ||
    CARD_PAYMENT_RECEIVED.test(body)
  )
    return null
  const totalDue =
    moneyAfter(
      body,
      /\b(?:total|tot\.?)\s*(?:amount\s*|amt\.?\s*)?(?:due|payable|outstanding)\b(?:\s*(?:of|is))?/,
    ) ?? moneyAfter(body, /\b(?:statement|bill)\s*(?:amount|amt\.?|balance|bal)\b(?:\s*(?:of|is))?/)
  if (totalDue == null) return null
  const minimumDue = moneyAfter(
    body,
    /\b(?:min(?:imum)?\.?)\s*(?:amount\s*|amt\.?\s*)?(?:due|payable)\b(?:\s*(?:of|is))?/,
  )
  const dueText =
    body.match(/\b(?:due (?:date|on|by)|pay(?:able)? by|by)\b[\s:]*(.{0,20})/i)?.[1] ?? ''
  return {
    bank: findBank(body, sender),
    last4: findLast4(body),
    totalDue,
    minimumDue,
    dueDate: findDate(dueText),
  }
}

/**
 * Whether a message that `parseAlert` could not read still looks like money
 * moving (an amount or a currency, and a money word), so the inbox shows its
 * text to log by hand rather than dropping it. OTPs, dues and offers never do.
 */
export function looksLikeMoneyAlert(text: string): boolean {
  if (!text.trim() || NOT_SPENDING.test(text)) return false
  const hasAmount =
    /(?:INR|Rs\.?|₹)\s*[\d,]+/i.test(text) || /\b\d[\d,]*(?:\.\d{1,2})?\b/.test(text)
  return hasAmount && MONEY_WORDS.test(text)
}

/** Whether a payee or payer reads like a card bill ("SBI CARD", "CRED", "HDFC CC BILL"). */
export function looksLikeCardBill(name: string): boolean {
  return CARD_PAYEE.test(name) || CARD_BILL_PHRASE.test(name)
}

/** A merchant name reduced to letters and digits, for matching against past entries. */
export function merchantKey(name: string): string {
  return name
    .toLowerCase()
    .replace(
      /\b(?:pvt|private|ltd|limited|llp|inc|india|technologies|tech|retail|services|payments?)\b/g,
      '',
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
