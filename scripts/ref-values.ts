import { calculate, calculateBoth } from '../lib/calculator/engine'
const START = new Date('2026-01-01')
const r1 = calculate({
  debts: [
    { id: 'a', name: 'A', balance: 500, interestRate: 0, minimumPayment: 100 },
    { id: 'b', name: 'B', balance: 1200, interestRate: 0, minimumPayment: 100 },
  ],
  extraPayment: 100, strategy: 'snowball', startDate: START,
})
console.log('rollover:', r1.debtFreeMonths, r1.totalInterestPaid, r1.totalAmountPaid)
const r2 = calculate({
  debts: [{ id: 'd', name: 'Loan', balance: 10000, interestRate: 12, minimumPayment: 300 }],
  extraPayment: 0, strategy: 'snowball', startDate: START,
})
console.log('single12:', r2.debtFreeMonths, r2.totalInterestPaid, r2.totalAmountPaid)
const both = calculateBoth({
  debts: [
    { id: 'x', name: 'X', balance: 3000, interestRate: 10, minimumPayment: 100 },
    { id: 'y', name: 'Y', balance: 8000, interestRate: 10, minimumPayment: 200 },
  ],
  extraPayment: 50, startDate: START,
})
console.log('sameTotal:', both.snowball.totalInterestPaid, both.avalanche.totalInterestPaid, both.snowball.debtFreeMonths, both.avalanche.debtFreeMonths, both.snowball.totalInterestPaid === both.avalanche.totalInterestPaid)

