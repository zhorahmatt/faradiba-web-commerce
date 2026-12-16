"use client";

import { useState, useTransition } from "react";

import type { CustomerInput, PlaceOrderResult } from "@/app/[toko]/keranjang/actions";
import { formatRupiah } from "@/lib/format";

const field =
  "w-full rounded-md border border-line bg-paper px-4 py-3 text-base placeholder:text-muted focus:border-ink/40 focus:outline-none aria-[invalid=true]:border-warn";

export function CheckoutForm({
  branchName,
  canOrder,
  subtotal,
  busy,
  onSubmit,
}: {
  branchName: string;
  canOrder: boolean;
  subtotal: number;
  busy: boolean;
  onSubmit: (customer: CustomerInput) => Promise<PlaceOrderResult>;
}) {
  const [fulfilment, setFulfilment] = useState<"antar" | "ambil">("antar");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (form: FormData) => {
    const customer: CustomerInput = {
      name: String(form.get("name") ?? ""),
      phone: String(form.get("phone") ?? ""),
      fulfilment,
      address: fulfilment === "antar" ? String(form.get("address") ?? "") : "",
      notes: String(form.get("notes") ?? ""),
    };
    startTransition(async () => {
      const result = await onSubmit(customer);
      if (result.ok) return;
      setFormError(result.error);
      setErrors(result.fields ?? {});
    });
  };

  const error = (name: string) =>
    errors[name] ? (
      <p id={`${name}-error`} className="mt-1.5 text-xs text-warn">
        {errors[name]}
      </p>
    ) : null;
  const invalid = (name: string) => ({
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });

  return (
    <form
      onSubmit={(e) => {
        // Not `action`: a form action resets the fields, and the visitor's details must stay
        // when the cart needs another look.
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
      className="space-y-5 border-t border-line pt-8"
      noValidate
    >
      <h2 className="font-serif text-xl font-normal">Data pemesan</h2>

      <div>
        <label htmlFor="name" className="mb-1.5 block text-sm">
          Nama
        </label>
        <input
          id="name"
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          className={field}
          {...invalid("name")}
        />
        {error("name")}
      </div>

      <div>
        <label htmlFor="phone" className="mb-1.5 block text-sm">
          Nomor HP (WhatsApp)
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0812xxxxxxx"
          required
          maxLength={20}
          className={field}
          {...invalid("phone")}
        />
        {error("phone")}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm">Cara terima</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["antar", "Diantar"],
              ["ambil", "Ambil di toko"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-4 py-3 text-sm has-checked:border-ink has-checked:ring-1 has-checked:ring-ink"
            >
              <input
                type="radio"
                name="fulfilment"
                value={value}
                checked={fulfilment === value}
                onChange={() => setFulfilment(value)}
                className="accent-ink"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {fulfilment === "antar" ? (
        <div>
          <label htmlFor="address" className="mb-1.5 block text-sm">
            Alamat pengiriman
          </label>
          <textarea
            id="address"
            name="address"
            autoComplete="street-address"
            rows={3}
            required
            maxLength={500}
            placeholder="Jalan, nomor rumah, kelurahan, kecamatan, kota"
            className={field}
            {...invalid("address")}
          />
          {error("address")}
        </div>
      ) : (
        <p className="rounded-md bg-cream px-4 py-3 text-sm text-ink-soft">
          Pesanan disiapkan di {branchName}. Admin mengabari lewat WhatsApp saat siap diambil.
        </p>
      )}

      <div>
        <label htmlFor="notes" className="mb-1.5 block text-sm">
          Catatan <span className="text-muted">(opsional)</span>
        </label>
        <input id="notes" name="notes" maxLength={300} className={field} />
      </div>

      {formError && (
        <p role="alert" className="text-sm text-warn">
          {formError}
        </p>
      )}

      {canOrder ? (
        <button
          type="submit"
          disabled={pending || busy}
          className="flex h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-sm font-medium text-paper transition hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? "Mengecek stok…" : `Pesan · ${formatRupiah(subtotal)}`}
        </button>
      ) : (
        <p className="rounded-md bg-cream px-4 py-3 text-sm text-ink-soft">
          Pemesanan online untuk {branchName} belum dibuka: nomor WhatsApp cabang belum diatur.
        </p>
      )}
      <p className="text-center text-xs leading-relaxed text-muted">
        Stok dan harga dicek ulang sebelum pesanan dibuat. Pesanan dikirim lewat WhatsApp; nama,
        nomor, dan alamat tidak disimpan di website.
      </p>
    </form>
  );
}
