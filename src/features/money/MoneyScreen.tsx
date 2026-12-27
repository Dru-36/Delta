import { Route, Routes } from 'react-router'
import { AccountForm, AccountsScreen } from './AccountsScreen'
import { BudgetsScreen, CategoryForm } from './BudgetsScreen'
import { CaptureSettings } from './InboxScreen'
import { MoneyHome } from './MoneyHome'
import { QuickAdd } from './QuickAdd'
import { SortScreen } from './SortScreen'
import { EarlierPayments, EditTag, NewTag, TagScreen } from './TagScreens'
import { TransactionForm } from './TransactionForm'
import { TransactionsScreen } from './TransactionsScreen'

/**
 * The Money tab (route money/*): the month at a glance, and its sub-screens as nested routes:
 * add (one line; add/full for the rest), transactions(/:id), accounts(/new|/:id), budgets(/new|/:id), inbox (payments to sort), tags/new,
 * tag/:tag(/edit|/earlier) and settings.
 */
export function MoneyScreen() {
  return (
    <Routes>
      <Route index element={<MoneyHome />} />
      <Route path="add" element={<QuickAdd />} />
      <Route path="add/full" element={<TransactionForm />} />
      <Route path="transactions" element={<TransactionsScreen />} />
      <Route path="transactions/:id" element={<TransactionForm />} />
      <Route path="accounts" element={<AccountsScreen />} />
      <Route path="accounts/new" element={<AccountForm />} />
      <Route path="accounts/:id" element={<AccountForm />} />
      <Route path="budgets" element={<BudgetsScreen />} />
      <Route path="budgets/new" element={<CategoryForm />} />
      <Route path="budgets/:id" element={<CategoryForm />} />
      <Route path="inbox" element={<SortScreen />} />
      <Route path="tags/new" element={<NewTag />} />
      <Route path="tag/:tag" element={<TagScreen />} />
      <Route path="tag/:tag/edit" element={<EditTag />} />
      <Route path="tag/:tag/earlier" element={<EarlierPayments />} />
      <Route path="settings" element={<CaptureSettings />} />
      <Route path="*" element={<MoneyHome />} />
    </Routes>
  )
}
