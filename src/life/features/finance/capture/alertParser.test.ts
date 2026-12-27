/**
 * Alerts written in the shapes Axis, ICICI and SBI use. These are
 * representative, not copies of real messages; real ones that fail to parse
 * should be added here (with account digits changed) when they turn up.
 */

import { describe, expect, it } from 'vitest'
import { looksLikeMoneyAlert, merchantKey, parseAlert, parseStatement } from './alertParser'

describe('parseAlert: spending', () => {
  it('reads an Axis UPI debit', () => {
    const text =
      'INR 240.00 debited\nA/c no. XX1234\n08-11-26, 13:02:11\nUPI/P2M/431234567890/SWIGGY\nNot you? SMS BLOCKUPI Cust ID to 919000000000\nAxis Bank'
    expect(parseAlert(text, 'AX-AXISBK')).toEqual({
      kind: 'expense',
      amount: 24000,
      merchant: 'SWIGGY',
      bank: 'axis',
      instrument: 'account',
      last4: '1234',
      date: '2026-11-08',
      balance: null,
      availableLimit: null,
    })
  })

  it('reads an ICICI account debit', () => {
    const text =
      'ICICI Bank Acct XX567 debited for Rs 450.00 on 07-Nov-26; ZOMATO LTD credited. UPI:431299887766. Call 18002662 for dispute. SMS BLOCK 567 to 9000000000.'
    expect(parseAlert(text, 'JM-ICICIT')).toMatchObject({
      kind: 'expense',
      amount: 45000,
      merchant: 'ZOMATO LTD',
      bank: 'icici',
      last4: '567',
      date: '2026-11-07',
    })
  })

  it('reads an ICICI card spend', () => {
    const text =
      'INR 1,250.00 spent using ICICI Bank Card XX9001 on 06-Nov-26 on AMAZON. Avl Limit: INR 4,12,345.00. If not you, call 1800 2662/SMS BLOCK 9001 to 9000000000'
    expect(parseAlert(text)).toMatchObject({
      kind: 'expense',
      amount: 125000,
      merchant: 'AMAZON',
      bank: 'icici',
      instrument: 'card',
      last4: '9001',
      date: '2026-11-06',
    })
  })

  it('reads an SBI UPI debit without a currency sign', () => {
    const text =
      'Dear UPI user A/C X1234 debited by 120.0 on date 05Nov26 trf to CHAI POINT Refno 431211112222. If not u? call 1800111109. -SBI'
    expect(parseAlert(text, 'VM-SBIUPI')).toMatchObject({
      kind: 'expense',
      amount: 12000,
      merchant: 'CHAI POINT',
      bank: 'sbi',
      last4: '1234',
      date: '2026-11-05',
    })
  })

  it('reads an SBI card spend', () => {
    const text =
      'Rs.3,499.00 spent on your SBI Credit Card ending 4321 at FLIPKART on 04/11/26. Trxn. not done by you? Report at https://sbicard.com/Dispute'
    expect(parseAlert(text, 'BP-SBICRD')).toMatchObject({
      kind: 'expense',
      amount: 349900,
      merchant: 'FLIPKART',
      bank: 'sbi',
      instrument: 'card',
      last4: '4321',
      date: '2026-11-04',
    })
  })

  it('reads an Axis card spend', () => {
    const text =
      'Spent INR 799 Axis Bank Card no. XX5678 03-11-26 19:20:11 IST NETFLIX Avl Limit: INR 2,50,000 Not you? SMS BLOCK 5678 to 919000000000'
    expect(parseAlert(text)).toMatchObject({
      kind: 'expense',
      amount: 79900,
      merchant: 'NETFLIX',
      bank: 'axis',
      instrument: 'card',
      last4: '5678',
      date: '2026-11-03',
    })
  })

  it('keeps the part of a UPI handle before the @', () => {
    expect(
      parseAlert(
        'Rs 60.00 debited from A/c XX1234 to VPA ramesh.tea@okaxis on 02-11-26. Ref 4311. -Axis Bank',
      )?.merchant,
    ).toBe('ramesh.tea')
  })

  it('parses an amount with no merchant named', () => {
    expect(
      parseAlert(
        'INR 2,000.00 withdrawn from A/c XX1234 on 01-11-26. Avl Bal INR 10,000. Axis Bank',
      ),
    ).toMatchObject({ kind: 'expense', amount: 200000, merchant: '' })
  })
})

describe('parseAlert: money in', () => {
  it('reads a salary credit', () => {
    const text =
      'INR 50,000.00 credited to A/c no. XX1234 on 01-11-26 by NEFT-ACME CORP. Avl Bal INR 82,000.00 - Axis Bank'
    expect(parseAlert(text)).toMatchObject({
      kind: 'income',
      amount: 5000000,
      merchant: 'NEFT-ACME CORP',
      bank: 'axis',
    })
  })

  it('reads a card refund', () => {
    const text =
      'Refund of INR 299.00 from MYNTRA has been credited to your ICICI Bank Card XX9001 on 02-Nov-26.'
    expect(parseAlert(text)).toMatchObject({
      kind: 'refund',
      amount: 29900,
      merchant: 'MYNTRA',
      instrument: 'card',
    })
  })
})

describe('parseAlert: refunds and cashback', () => {
  it.each([
    [
      'Axis',
      'INR 450.00 reversed to A/c no. XX1234 on 06-11-26. Refund for ZOMATO. Avl Bal INR 9,000.00 - Axis Bank',
      { merchant: 'ZOMATO', bank: 'axis', instrument: 'account', amount: 45000 },
    ],
    [
      'ICICI',
      'Refund of INR 1,299.00 from AMAZON has been credited to your ICICI Bank Credit Card XX9001 on 02-Nov-26.',
      { merchant: 'AMAZON', bank: 'icici', instrument: 'card', amount: 129900 },
    ],
    [
      'SBI',
      'Rs.799.00 refunded to your SBI Credit Card ending 4321 for NETFLIX on 04/11/26. Avl Limit Rs 90,000',
      { bank: 'sbi', instrument: 'card', amount: 79900 },
    ],
    [
      'HDFC',
      'Cashback of Rs 50.00 credited to your HDFC Bank A/c XX7788 on 05-11-26',
      { bank: 'hdfc', instrument: 'account', amount: 5000 },
    ],
  ])('reads a %s refund or cashback as money back', (_bank, text, expected) => {
    expect(parseAlert(text)).toMatchObject({ kind: 'refund', ...expected })
  })
})

describe('parseAlert: ATM and cash withdrawals', () => {
  it.each([
    [
      'Axis',
      'INR 5,000.00 debited\nA/c no. XX1234\n05-11-26, 11:02:11\nATM-CASH/431234/AXIS ATM DOWNTOWN\nAxis Bank',
      { bank: 'axis', last4: '1234', amount: 500000 },
    ],
    [
      'ICICI',
      'ICICI Bank Acct XX567 debited with Rs 10,000.00 on 07-Nov-26 for cash withdrawal at ATM. Avl Bal Rs 50,000.00.',
      { bank: 'icici', last4: '567', amount: 1000000 },
    ],
    [
      'SBI',
      'Dear Customer, Rs.2000.0 withdrawn at SBI ATM S1NW000123 from A/c X1234 on 05Nov26. Avl Bal Rs 5,000.00 -SBI',
      { bank: 'sbi', last4: '1234', amount: 200000 },
    ],
    [
      'SBI ATW',
      'Your a/c no. XXXXXXX1234 is debited for Rs.3,000.00 on 05-11-26 (ATW). Avl Bal Rs 4,000.00 -SBI',
      { bank: 'sbi', last4: '1234', amount: 300000 },
    ],
    [
      'HDFC',
      'HDFC Bank: Rs 5000.00 debited from A/c XX1234 on 05-11-26 via ATM WDL. Avl bal Rs 20,000.00',
      { bank: 'hdfc', last4: '1234', amount: 500000 },
    ],
    [
      'NFS',
      'Rs 1,000.00 debited from A/c XX1234 on 05-11-26 NFS/ATM WDL/Other Bank ATM. Axis Bank',
      { bank: 'axis', last4: '1234', amount: 100000 },
    ],
  ])('reads a %s ATM withdrawal as cash out of the bank account', (_bank, text, expected) => {
    expect(parseAlert(text)).toMatchObject({
      kind: 'withdrawal',
      instrument: 'account',
      ...expected,
    })
  })

  it('does not treat a plain withdrawal with no ATM or cash wording, a failed ATM attempt or a reversal as a withdrawal', () => {
    expect(
      parseAlert(
        'INR 2,000.00 withdrawn from A/c XX1234 on 01-11-26. Avl Bal INR 10,000. Axis Bank',
      )?.kind,
    ).toBe('expense')
    expect(parseAlert('ATM withdrawal of Rs 2,000 failed on A/c XX1234')).toBeNull()
    expect(parseAlert('ATM withdrawal of Rs 2,000 from A/c XX1234 has been reversed')?.kind).toBe(
      'refund',
    )
  })
})

describe('parseAlert: not spending', () => {
  it.each([
    [
      'an OTP',
      '123456 is the OTP for txn of INR 999.00 at AMAZON on ICICI Bank card XX9001. Do not share it with anyone.',
    ],
    [
      'an upcoming mandate debit',
      'Rs 499 will be debited from your A/c XX1234 on 10-Nov-26 towards NETFLIX mandate. Axis Bank',
    ],
    [
      'a declined transaction',
      'Your txn of INR 2,000 at XYZ STORE on SBI Card XX4321 was declined due to incorrect PIN.',
    ],
    [
      'a due reminder',
      'Your SBI Card statement is generated. Total amount due Rs 12,345. Minimum due Rs 600 by 20-Nov-26.',
    ],
    ['a message with no amount', 'Dear customer, your Axis Bank debit card has been dispatched.'],
  ])('ignores %s', (_label, text) => {
    expect(parseAlert(text)).toBeNull()
  })
})

describe('parseAlert: other wordings', () => {
  it("reads a bare amount before the action word, and a 'for …' merchant", () => {
    expect(parseAlert('20,000 debited from your account for shaadi.com')).toMatchObject({
      kind: 'expense',
      amount: 2000000,
      merchant: 'shaadi.com',
    })
    expect(parseAlert('20,000 debited from your account for Flipkart.')).toMatchObject({
      amount: 2000000,
      merchant: 'Flipkart',
    })
  })

  it('reads a bare amount after the action word', () => {
    expect(parseAlert('Your account was debited 1,499.50 at DMART on 05-11-26')).toMatchObject({
      amount: 149950,
      merchant: 'DMART',
    })
  })

  it.each([
    ['Debit of Rs 500.00 from A/c XX1234 on 05-11-26 towards BESCOM. -Axis', 50000],
    ['Purchase of INR 1,200.00 made on your SBI Card XX4321 at CROMA on 05/11/26', 120000],
    ['Txn of Rs.250.00 done on ICICI Bank Card XX9001 at UBER on 05-Nov-26', 25000],
    ['Your A/c XX1234 has a debit by transfer of Rs 3,000.00 on 05Nov26. -SBI', 300000],
    ['Rs 99 charged for NETFLIX on your Axis Bank Card XX5678', 9900],
    ['NACH debit of INR 5,000 for HDFC MF SIP on A/c XX1234', 500000],
  ])('reads spending: %s', (text, amount) => {
    expect(parseAlert(text)).toMatchObject({ kind: 'expense', amount })
  })

  it("reads a 'towards …' merchant", () => {
    expect(parseAlert('Debit of Rs 500.00 from A/c XX5678 towards BESCOM. -SBI')).toMatchObject({
      merchant: 'BESCOM',
      bank: 'sbi',
      last4: '5678',
    })
  })

  it('treats a refund or reversal as money back, even when it says transaction', () => {
    expect(
      parseAlert('Transaction of Rs 450 at ZOMATO on your card XX9001 has been reversed'),
    ).toMatchObject({ kind: 'refund', amount: 45000 })
  })

  it('decides direction by the first action word', () => {
    expect(
      parseAlert('Rs 500.00 credited to A/c XX1234 from RAMESH. UPI txn ref 4311'),
    ).toMatchObject({ kind: 'income', amount: 50000 })
  })

  it('reads the balance or card limit the alert states', () => {
    expect(
      parseAlert(
        'INR 50,000.00 credited to A/c no. XX1234 on 01-11-26 by NEFT-ACME CORP. Avl Bal INR 82,000.00 - Axis Bank',
      )?.balance,
    ).toBe(8200000)
    expect(
      parseAlert('Rs 240 debited from A/c XX1234 to SWIGGY. Available Balance: Rs.1,234.50')
        ?.balance,
    ).toBe(123450)
    expect(
      parseAlert(
        'INR 1,250.00 spent using ICICI Bank Card XX9001 on 06-Nov-26 on AMAZON. Avl Limit: INR 4,12,345.00.',
      ),
    ).toMatchObject({ balance: null, availableLimit: 41234500 })
  })

  it('ignores offers that mention money', () => {
    expect(
      parseAlert(
        'Congratulations! You are eligible for a pre-approved loan of Rs 5 lakh. Apply now',
      ),
    ).toBeNull()
  })
})

describe('parseAlert: card bill payments', () => {
  it.each([
    'We have received payment of Rs.20,000.00 on 05-Nov-26 towards your SBI Credit Card ending with XX1234. Thank you.',
    'Payment of Rs.20,000.00 received on 05/11/26 for your SBI Credit Card ending 1234. Avl Limit Rs 1,20,000',
    'Dear Cardholder, payment of Rs 20000 has been credited to your SBI Credit Card ending 1234 on 05Nov26.',
    'Thank you for payment of Rs.20,000.00 towards your SBI Credit Card XX1234 received on 05/11/26',
    'We have received payment of Rs. 20,000.00 for your SBI Card ending 1234',
  ])("reads the card's side as a payment, never as money in: %s", (text) => {
    expect(parseAlert(text, 'BP-SBICRD')).toMatchObject({
      kind: 'payment',
      amount: 2000000,
      merchant: '',
      bank: 'sbi',
      instrument: 'card',
      last4: '1234',
    })
  })

  it("reads the bank's side as a payment from the account, not a card spend", () => {
    const text =
      'Dear UPI user A/C X5678 debited by 20000.0 on date 05Nov26 trf to SBI CARD Refno 431211112222. -SBI'
    expect(parseAlert(text, 'VM-SBIUPI')).toMatchObject({
      kind: 'payment',
      amount: 2000000,
      instrument: 'account',
      last4: '5678',
      merchant: 'SBI CARD',
      cardBank: 'sbi',
    })
  })

  it.each([
    [
      'INR 20,000.00 debited\nA/c no. XX1234\n05-11-26, 13:02:11\nUPI/P2M/431234567890/CRED\nAxis Bank',
      'CRED',
    ],
    ['Rs 15,000 debited from A/c XX1234 towards credit card bill payment on 05-11-26. -Axis', null],
  ])('reads a bill paid through an app or by bank transfer: %s', (text, merchant) => {
    const parsed = parseAlert(text)
    expect(parsed).toMatchObject({ kind: 'payment', instrument: 'account', last4: '1234' })
    if (merchant) expect(parsed?.merchant).toBe(merchant)
  })

  it('keeps card spends as spending, and reads ATM withdrawals and refunds as their own kinds', () => {
    expect(
      parseAlert('Rs.3,499.00 spent on your SBI Credit Card ending 4321 at FLIPKART on 04/11/26.')
        ?.kind,
    ).toBe('expense')
    expect(parseAlert('Withdrawal of Rs 2,000 from ATM using card XX1234 on 05-11-26')?.kind).toBe(
      'withdrawal',
    )
    expect(
      parseAlert(
        'Refund of INR 299.00 from MYNTRA has been credited to your ICICI Bank Card XX9001 on 02-Nov-26.',
      )?.kind,
    ).toBe('refund')
  })
})

describe('parseStatement', () => {
  it('reads what the bank says the bill is', () => {
    expect(
      parseStatement(
        'E-statement of SBI Credit Card ending 1234 dated 15/11/26 has been sent to your email. Total Amt Due Rs.18,402.00; Min Amt Due Rs.920.00; Payable by 05/12/26.',
      ),
    ).toEqual({
      bank: 'sbi',
      last4: '1234',
      totalDue: 1840200,
      minimumDue: 92000,
      dueDate: '2026-12-05',
    })
    expect(
      parseStatement(
        'ICICI Bank Credit Card XX9001 Statement: Total amount due INR 8,000.00, Minimum due INR 400.00, Due date 03-Dec-26.',
      ),
    ).toMatchObject({ bank: 'icici', totalDue: 800000, dueDate: '2026-12-03' })
  })

  it('ignores spends and payment confirmations', () => {
    expect(
      parseStatement(
        'Rs.3,499.00 spent on your SBI Credit Card ending 4321 at FLIPKART on 04/11/26.',
      ),
    ).toBeNull()
    expect(
      parseStatement(
        'We have received payment of Rs.20,000.00 towards your SBI Credit Card ending 1234.',
      ),
    ).toBeNull()
  })
})

describe('looksLikeMoneyAlert', () => {
  it('keeps an unreadable message that has an amount and a money word', () => {
    expect(looksLikeMoneyAlert('Payment of 5000 processed for your EMI')).toBe(true)
  })

  it('drops OTPs, offers and messages with no money word', () => {
    expect(looksLikeMoneyAlert('123456 is your OTP for a txn of Rs 999')).toBe(false)
    expect(looksLikeMoneyAlert('You are eligible for a loan of Rs 2 lakh')).toBe(false)
    expect(looksLikeMoneyAlert('Your debit card has been dispatched. Track it at 1800 1234')).toBe(
      false,
    )
  })
})

describe('merchantKey', () => {
  it('matches names that differ only in suffixes and punctuation', () => {
    expect(merchantKey('ZOMATO LTD')).toBe(merchantKey('Zomato'))
    expect(merchantKey('Swiggy Pvt. Ltd.')).toBe('swiggy')
  })
})

describe('payments in another currency', () => {
  const card = (paid: string, rest = '') =>
    `Spent ${paid}\nAxis Bank Card no. XX1234\n26-12-26 13:05:10\nNOODLE PLACE\nAvl Limit: INR 80,000.00${rest}`

  it('is never read as rupees, nor as the card limit', () => {
    for (const paid of ['USD 12.50', 'VND 250000', '$12.50', '12.50 EUR'])
      expect(parseAlert(card(paid), 'AX-AXISBK')).toBeNull()
    expect(
      parseAlert('USD 12.50 spent on your Credit Card ending 1234 at NOODLE CAFE on 26/12/26.'),
    ).toBeNull()
    expect(parseAlert(card('USD 12.50', '\nMarkup fee Rs. 40.00'), 'AX-AXISBK')).toBeNull()
  })

  it('still shows, so it can be logged by hand', () => {
    expect(looksLikeMoneyAlert(card('VND 250000'))).toBe(true)
    expect(looksLikeMoneyAlert('USD 12.50 spent on your Credit Card at NOODLE CAFE.')).toBe(true)
  })

  it('uses the rupee amount when the bank gives one', () => {
    expect(
      parseAlert('You have spent LKR 4,500.00 on Card x1234 at NOODLE CAFE. Approx Rs. 1,250.00'),
    ).toMatchObject({ kind: 'expense', amount: 125_000 })
    expect(parseAlert(card('INR 450'), 'AX-AXISBK')).toMatchObject({ amount: 45_000 })
  })
})
