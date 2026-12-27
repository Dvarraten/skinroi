// Add page: everything the user records by hand. Three tabs, each with its own
// address: an item they bought, a deposit or a withdrawal.
import React from "react";
import PageHeader, { Page } from "../components/PageHeader";
import { ADD_CHOICES, Segmented } from "../components/ui";
import AddItemPage from "./AddItemPage";
import TransactionPage from "./TransactionPage";

// `tab` is the page's route: 'add' (item) | 'deposit' | 'withdrawal'.
export default function AddPage({ tab = "add", onTab, theme, items, onAddTransaction, balanceAdjust, onBalanceAdjust, ...itemProps }) {
  return (
    <Page width="max-w-5xl">
      <PageHeader
        theme={theme}
        title="Add"
        hint="Trades made on Steam show up under Trades by themselves. Use this for everything else."
      >
        <Segmented theme={theme} value={tab} onChange={onTab} options={ADD_CHOICES} ariaLabel="What to add" />
      </PageHeader>
      {tab === "add"
        ? <AddItemPage theme={theme} items={items} {...itemProps} />
        : <TransactionPage type={tab} theme={theme} items={items} onAdd={onAddTransaction} balanceAdjust={balanceAdjust} onBalanceAdjust={onBalanceAdjust} />}
    </Page>
  );
}
