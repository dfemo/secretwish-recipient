"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Landmark, Plus, X } from "lucide-react";
import { useApi } from "@/shared/lib/api";
import { BankAccountForm } from "@/shared/ui/bank-account";
import { useSession } from "@/shared/lib/session";
import { Drawer, Modal } from "@/shared/ui/overlay";
import { Button, Card, CardHeader, ErrorState, Notice, Spinner } from "@/shared/ui/primitives";

export type PayoutAccount = { bankName: string; accountName: string; accountNumber: string; updatedAt: string; bankCode?: string | null; verified?: boolean; needsBankCode?: boolean } | null;

/** Whether this recipient has told VeilWish where to send cash gifts. undefined while loading. */
export function usePayoutAccount() {
  const { data, loading, reload } = useApi<PayoutAccount>("/recipient/payout-account");
  return { account: data, hasAccount: loading ? undefined : !!data, reload };
}

/** Bank details for cash gifts. With a payout engine set up, the bank is picked from a list and the account name is confirmed with the
 * bank; people outside Nigeria can use Stripe instead. The number is encrypted and only its last 4 digits are ever shown again. */
export function BankDetailsForm({ onSaved, onCancel, submitLabel = "Save bank details", cancelLabel = "Cancel" }: { onSaved: () => void; onCancel?: () => void; submitLabel?: string; cancelLabel?: string }) {
  return <BankAccountForm endpoint="/recipient/payout-account" connectFor="me" onSaved={onSaved} onCancel={onCancel} submitLabel={submitLabel} cancelLabel={cancelLabel} />;
}

/** Details typed in before there was a bank list need the bank picked from it once, so money can be sent to them. */
export function useNeedsBank(account: PayoutAccount | undefined) {
  const { data: banks } = useApi<{ engine: string | null }>("/payments/banks?country=NG");
  return !!account?.needsBankCode && !!banks?.engine;
}

export const CHOOSE_BANK_AGAIN = "Please choose your bank again from the list so we can send money to this account.";

/** The saved account: bank, last 4 digits and the name on it. */
export function PayoutAccountSummary({ account, action }: { account: NonNullable<PayoutAccount>; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Landmark className="size-6 shrink-0 text-plum-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{account.bankName} {account.accountNumber}</p>
        <p className="text-xs text-ink-500">{account.accountName}{account.verified ? " · confirmed by your bank" : ""}</p>
      </div>
      {action}
    </div>
  );
}

/** Bank details under Privacy & settings: what's saved, with a panel from the right to add or change it. */
export function BankDetailsCard({ className }: { className?: string }) {
  const { data: account, error, loading, reload } = useApi<PayoutAccount>("/recipient/payout-account");
  const needsBank = useNeedsBank(account);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const title = account ? "Change bank account" : "Add bank account";
  return (
    <>
      <Card className={className}>
        <CardHeader title="Bank account" description="Where we send your cash gifts. Gifters never see it." />
        <div className="p-5 pt-3">
          {error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : loading ? (
            <Spinner />
          ) : account ? (
            <>
              {needsBank && <Notice className="mb-4" tone="warning">{CHOOSE_BANK_AGAIN}</Notice>}
              <PayoutAccountSummary account={account} action={<Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Change</Button>} />
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-700">You haven&apos;t added a bank account yet. Add one so cash gifts can reach you.</p>
              <Button size="sm" icon={Plus} onClick={() => setOpen(true)}>Add bank account</Button>
            </div>
          )}
        </div>
      </Card>
      {/* Outside the card: its blurred background would keep the panel inside it. */}
      <Drawer open={open} onClose={close} side="right" label={title}>
        <div className="flex items-start justify-between gap-3 border-b border-ink-100 p-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-plum-900">{title}</h2>
            <p className="mt-1 text-sm text-ink-500">Your account number is encrypted, and only its last 4 digits are ever shown.</p>
          </div>
          <button type="button" autoFocus onClick={close} className="grid size-9 shrink-0 place-items-center rounded-full text-ink-500 hover:bg-ink-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="p-5">
          {account && <div className="mb-5 rounded-2xl bg-plum-50 p-4"><p className="mb-2 text-xs font-semibold text-plum-800">Saved now</p><PayoutAccountSummary account={account} /></div>}
          <BankDetailsForm onSaved={() => { close(); reload(); }} onCancel={close} />
        </div>
      </Drawer>
    </>
  );
}

/** Asks for bank details right when they're needed, e.g. just after adding a cash wish, so gifters' money can reach the recipient. */
export function BankDetailsModal({ onClose, reason }: { onClose: () => void; reason?: string }) {
  return (
    <Modal open onClose={onClose} size="sm" title="Where should we send your cash?" description={reason ?? "Add your bank details so VeilWish can pay cash gifts straight into your account."}>
      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-plum-50 p-3 text-sm text-plum-800">
        <Landmark className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p>Your account number is encrypted, and only its last 4 digits are ever shown. You can change it any time under Gifts → Cash.</p>
      </div>
      <BankDetailsForm onSaved={onClose} onCancel={onClose} cancelLabel="Later" />
    </Modal>
  );
}

/**
 * After signing in, reminds a recipient with no bank details to add them, so cash gifts can be paid without delay. Shown once per
 * browser session (Later hides it until they next sign in), never in demo mode, and not on the Gifts page, which has the form.
 */
export function BankDetailsReminder() {
  const { profile, isDemo } = useSession();
  const pathname = usePathname();
  const { hasAccount, reload } = usePayoutAccount();
  const [open, setOpen] = useState(false);
  const key = profile ? `secretwish.recipient.bankReminder.${profile.id}` : null;
  useEffect(() => {
    if (!key || isDemo || hasAccount !== false || pathname.startsWith("/gifts")) return;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "shown");
    } catch {
      /* storage unavailable: show it this once */
    }
    setOpen(true);
  }, [key, isDemo, hasAccount, pathname]);
  if (!open) return null;
  return (
    <BankDetailsModal
      reason="Add your bank details now so any cash gift people send you can be paid straight into your account."
      onClose={() => { setOpen(false); reload(); }}
    />
  );
}
