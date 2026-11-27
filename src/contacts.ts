/** Fictional counterparties the Chaser can write to. Customer addresses come from the inbox. */
export const CONTACTS = [
	{ address: "support@paystream.example", who: "Paystream merchant support", handles: "missing or wrong payouts, refunds, fees, chargebacks on Paystream" },
	{ address: "ops@walletpay.example", who: "WalletPay merchant operations", handles: "WalletPay payouts, fees and refunds" },
	{ address: "payments@northbank.example", who: "Northbank payments desk (the store's bank)", handles: "deposits not received, short deposits, FX conversion rates" },
	{ address: "team@northwind.example", who: "Northwind store operations", handles: "order status fixes, customer contact, internal follow-up" },
]
