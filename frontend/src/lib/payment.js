/*
  Where adopters send money. There is no online payment: people transfer the amount with their
  adoption's reference (like TMR-0012) and Saltwater Marina marks it paid once it arrives.
  placeholder: replace the account details below with Saltwater Marina's real ones before launch.
*/

export const PAY_TO = [
  {
    way: 'Bank transfer',
    rows: [
      ['Account title', 'Saltwater Marina'],
      ['Bank', 'Your bank name here'],
      ['IBAN', 'PK00 XXXX 0000 0000 0000 0000'],
    ],
  },
  {
    way: 'JazzCash or Easypaisa',
    rows: [
      ['Account title', 'Saltwater Marina'],
      ['Mobile account', '03XX XXXXXXX'],
    ],
  },
]

// how long staff usually take to see a transfer and mark it paid
export const CONFIRM_TIME = 'within two working days'
