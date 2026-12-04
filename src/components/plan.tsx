"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Crown } from "lucide-react";
import { useApi } from "@/shared/lib/api";
import { date } from "@/shared/lib/format";
import { PlansDialog, usePlanSummary } from "@/shared/ui/pricing";
import { Badge, Button, Card, CardHeader, ErrorState, Spinner } from "@/shared/ui/primitives";
import type { Allowance } from "@/lib/types";

/** Opens the plans under Privacy & settings. */
export const PLANS_HREF = "/privacy?plans=1";

/** The plan under Privacy & settings: what it is, how long it runs and the wishlists it gives, with the plans to choose from one click away. */
export function PlanCard({ className }: { className?: string }) {
  const { data: plan, error, loading, reload } = usePlanSummary("customer");
  const { data: allowance } = useApi<Allowance>("/recipient/wishlist-allowance");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (new URL(window.location.href).searchParams.get("plans") === "1") setOpen(true);
  }, []);
  const ending = !!plan?.active && plan.daysLeft <= 7;
  const renew = !!plan && (plan.expired || ending);
  return (
    <>
      <Card className={className}>
        <CardHeader title="Your plan" description="How many wishlists you can create, and what else you can do." />
        <div className="p-5 pt-3">
          {error && !plan ? (
            <ErrorState error={error} onRetry={reload} />
          ) : loading && !plan ? (
            <Spinner />
          ) : plan && (
            <div className="flex flex-wrap items-center gap-3">
              <Crown className="size-6 shrink-0 text-plum-700" aria-hidden />
              <div className="min-w-0 flex-1 basis-44">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {plan.name}{plan.period && ` · ${plan.period === "Yearly" ? "yearly" : "monthly"}`}
                  {ending ? <Badge tone="warning">Ends soon</Badge> : plan.active ? <Badge tone="success">Active</Badge> : plan.expired ? <Badge tone="danger">Expired</Badge> : null}
                </p>
                <p className="text-xs text-ink-500">
                  {plan.active ? `Until ${date(plan.paidUntil)}. ` : plan.expired ? `Ended on ${date(plan.paidUntil)}. ` : ""}
                  {allowance && `${allowance.monthlyLimit} new wishlist${allowance.monthlyLimit === 1 ? "" : "s"} a month, ${allowance.monthlyLeft} left this month.`}
                </p>
              </div>
              <Button size="sm" variant={plan.isFree || renew ? "primary" : "secondary"} onClick={() => setOpen(true)}>{renew ? "Renew plan" : plan.isFree ? "Choose a plan" : "Manage plan"}</Button>
            </div>
          )}
        </div>
      </Card>
      <PlansDialog open={open} onClose={() => setOpen(false)} audience="customer" current={plan?.plan} next="/privacy" onSwitched={reload} />
    </>
  );
}

/** A message from VeilWish where "Subscribe" opens the plans. */
export function WithPlansLink({ text }: { text: string }) {
  const at = text.indexOf("Subscribe");
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <Link href={PLANS_HREF} className="font-semibold underline underline-offset-2">Subscribe</Link>
      {text.slice(at + "Subscribe".length)}
    </>
  );
}
