"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/shared/lib/session";
import { Globe2, Link2, Lock } from "lucide-react";
import { api, ApiError, useApi, useMutation } from "@/shared/lib/api";
import { date } from "@/shared/lib/format";
import { Button, cx, Field, Input, Notice, Select, Switch, Textarea } from "@/shared/ui/primitives";
import { Modal, useToast } from "@/shared/ui/overlay";
import { WithPlansLink } from "@/components/plan";
import type { Allowance, Wishlist } from "@/lib/types";

export const visibilityOptions = [
  { v: "Private", icon: Lock, title: "Private", body: "Only you can see it." },
  { v: "Link", icon: Link2, title: "Anyone with the link", body: "Share a private link with chosen people." },
  { v: "Public", icon: Globe2, title: "Publicly discoverable", body: "Senders can find it in VeilWish." },
] as const;

const occasions = ["Birthday", "Wedding", "Anniversary", "Graduation", "Housewarming", "Baby shower", "Just because"];

/** Create or edit a wishlist. Public discovery requires an explicit consent tick (also enforced by the API). */
export function WishlistForm({ open, onClose, existing, onSaved }: { open: boolean; onClose: () => void; existing?: Wishlist; onSaved?: (id: string) => void }) {
  const toast = useToast();
  const { currency, meta } = useSession();
  const [f, setF] = useState({ title: "", description: "", occasion: "", eventDate: "", visibility: "Private", confirmPublic: false, currency, deliverViaHub: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  // How many lists are left this month/year and whether a birthday list is still possible.
  const allowance = useApi<Allowance>(open ? "/recipient/wishlist-allowance" : null).data;
  const birthday = f.occasion === "Birthday";
  const blocked = existing ? (birthday && !existing.isBirthday ? allowance?.birthdayBlocked : null) : birthday ? allowance?.birthdayBlocked : allowance?.blocked;
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF(
      existing
        ? { title: existing.title, description: existing.description, occasion: existing.occasion ?? "", eventDate: existing.eventDate ?? "", visibility: existing.visibility, confirmPublic: existing.visibility === "Public", currency: existing.currency ?? "USD", deliverViaHub: !!existing.deliverViaHub }
        : { title: "", description: "", occasion: "", eventDate: "", visibility: "Private", confirmPublic: false, currency, deliverViaHub: false },
    );
  }, [open, existing, currency]);

  const save = useMutation(() =>
    api<{ id: string }>(existing ? `/recipient/wishlists/${existing.id}` : "/recipient/wishlists", {
      method: existing ? "PUT" : "POST",
      body: { ...f, occasion: f.occasion || null, eventDate: f.eventDate || null },
    }),
  );

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!f.title.trim()) e.title = "Give your wishlist a name.";
    if (f.title.length > 80) e.title = "Keep it under 80 characters.";
    if (f.visibility === "Public" && !f.confirmPublic) e.confirmPublic = "Please confirm you want this list to be public.";
    setErrors(e);
    if (Object.keys(e).length) return;
    const r = await save.run();
    if (r) {
      toast({ tone: "success", title: existing ? "Wishlist updated" : "Wishlist created" });
      onClose();
      onSaved?.(r.id);
    }
  };
  const serverError = save.error instanceof ApiError ? save.error.message : null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={existing ? "Wishlist settings" : "Create a wishlist"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={save.pending} disabled={!!blocked} onClick={submit}>{existing ? "Save changes" : "Create wishlist"}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {!existing && allowance && !blocked && (
          <p className="text-xs text-ink-500 sm:col-span-2">
            {allowance.monthlyLeft} of {allowance.monthlyLimit} new wishlist{allowance.monthlyLimit === 1 ? "" : "s"} left this month on the {allowance.plan} plan
            {allowance.yearlyLimit != null && ` · ${allowance.yearlyLeft} of ${allowance.yearlyLimit} this year until you send a gift`}.
          </p>
        )}
        {blocked && <Notice tone="warning" className="sm:col-span-2"><WithPlansLink text={blocked} /></Notice>}
        <Field label="Title" required className="sm:col-span-2" error={errors.title}>
          {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={!!errors.title} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="My 30th birthday" />}
        </Field>
        <Field label="Description" className="sm:col-span-2" hint="Optional — a note for people browsing your list.">
          {(id, d) => <Textarea id={id} aria-describedby={d} maxLength={400} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}
        </Field>
        <Field label="Currency" hint="You enter prices and cash amounts in this currency, and people viewing your list see it too.">
          {(id, d) => (
            <Select id={id} aria-describedby={d} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
              {(meta?.currencies ?? [{ code: "NGN", name: "Nigerian naira", perUsd: 0 }, { code: "USD", name: "US dollar", perUsd: 1 }]).map((c) => (
                <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Occasion">
          {(id) => (
            <Select id={id} value={f.occasion} disabled={existing?.isBirthday} onChange={(e) => setF({ ...f, occasion: e.target.value })}>
              <option value="">No occasion</option>
              {occasions.map((o) => (<option key={o}>{o}</option>))}
            </Select>
          )}
        </Field>
        {birthday ? (
          <Field label="Date" hint="Birthday lists are dated for your birthday. One a year, until your birthday has passed.">
            {(id, d) => <Input id={id} aria-describedby={d} value={existing?.eventDate ? date(existing.eventDate) : allowance?.birthday ? date(allowance.birthday) : "Your birthday"} disabled readOnly />}
          </Field>
        ) : (
          <Field label="Date">{(id) => <Input id={id} type="date" value={f.eventDate} onChange={(e) => setF({ ...f, eventDate: e.target.value })} />}</Field>
        )}
        <fieldset className="sm:col-span-2">
          <legend className="mb-2 text-[13px] font-semibold text-ink-700">Who can see it?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {visibilityOptions.map((o) => (
              <label key={o.v} className={cx("flex cursor-pointer flex-col gap-1 rounded-2xl border p-3 text-sm", f.visibility === o.v ? "border-plum-500 bg-plum-50" : "border-ink-200 hover:border-plum-200")}>
                <span className="flex items-center gap-2 font-semibold">
                  <input type="radio" name="visibility" className="accent-plum-700" checked={f.visibility === o.v} onChange={() => setF({ ...f, visibility: o.v, confirmPublic: false })} />
                  <o.icon className="size-4 text-plum-600" aria-hidden /> {o.title}
                </span>
                <span className="text-xs text-ink-500">{o.body}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {f.visibility === "Public" && (
          <div className="sm:col-span-2">
            <label className="flex items-start gap-3 rounded-xl bg-gold-100/60 p-3 text-[13px]">
              <input type="checkbox" className="mt-0.5 accent-plum-700" checked={f.confirmPublic} onChange={(e) => setF({ ...f, confirmPublic: e.target.checked })} />
              <span>I understand this wishlist&apos;s title, first name, city and items will be discoverable by VeilWish senders. My address is never shown.</span>
            </label>
            {errors.confirmPublic && <p className="mt-1 text-xs font-medium text-danger-700" role="alert">{errors.confirmPublic}</p>}
          </div>
        )}
        <div className="sm:col-span-2">
          <Switch
            checked={f.deliverViaHub}
            onChange={(v) => setF({ ...f, deliverViaHub: v })}
            label="VeilWish delivers my gifts"
            description="Vendors bring your gifts to the VeilWish hub; we check them and deliver them to you together. Lists with gifts from several vendors always work this way."
          />
        </div>
        {serverError && <Notice tone="danger" className="sm:col-span-2"><WithPlansLink text={serverError} /></Notice>}
      </div>
    </Modal>
  );
}
