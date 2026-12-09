"use client";

import { useEffect, useState } from "react";
import type { Business } from "@/lib/types";
import { useT } from "@/components/lang-provider";

type TriState = "yes" | "no" | "unknown";
const toTri = (v: boolean | null): TriState =>
  v === true ? "yes" : v === false ? "no" : "unknown";
const fromTri = (v: TriState): boolean | null =>
  v === "yes" ? true : v === "no" ? false : null;

const inputCls =
  "h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-teal-600 focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
      </span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

interface AgentUse {
  id: string;
  tool_name: string;
  response_status: string;
  agent_identifier: string | null;
  created_at: string;
}

export function MerchantBusinessEditor({
  businesses,
  onChanged,
}: {
  businesses: Business[];
  onChanged: () => void;
}) {
  const t = useT();
  const [selected, setSelected] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<Business | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [agentUse, setAgentUse] = useState<AgentUse[]>([]);
  // form state mirrors detail
  const [form, setForm] = useState({
    name: "",
    nameKo: "",
    category: "",
    area: "",
    address: "",
    phone: "",
    website: "",
    image: "",
    description: "",
    englishMenu: "unknown" as TriState,
    foreignCard: "unknown" as TriState,
    taxRefund: "unknown" as TriState,
    languages: "",
    reservable: false,
    priceMin: "",
    priceMax: "",
    hours: "",
    closed: "",
  });
  const [newMenu, setNewMenu] = useState({ name: "", nameEn: "", price: "" });

  useEffect(() => {
    if (!selected || creating) return;
    fetch(`/api/v1/businesses/${selected}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.business) {
          const b = d.business as Business;
          setDetail(b);
          setForm({
            name: b.name,
            nameKo: b.nameKo ?? "",
            category: b.category,
            area: b.area,
            address: b.address,
            phone: b.phone ?? "",
            website: "",
            image: b.imageUrl ?? "",
            description: b.description,
            englishMenu: toTri(b.attributes.englishMenu),
            foreignCard: toTri(b.attributes.foreignCard),
            taxRefund: toTri(b.attributes.taxRefund),
            languages: b.attributes.supportedLanguages.join(", "),
            reservable: b.attributes.reservationAvailable,
            priceMin: b.attributes.priceMin?.toString() ?? "",
            priceMax: b.attributes.priceMax?.toString() ?? "",
            hours: b.attributes.businessHours ?? "",
            closed: b.attributes.closedDays ?? "",
          });
        }
      })
      .catch(() => setDetail(null));
    fetch(`/api/v1/merchant/agent-requests?business_id=${selected}`)
      .then((r) => r.json())
      .then((d) => setAgentUse(d.requests ?? []))
      .catch(() => setAgentUse([]));
  }, [selected, creating]);

  const set = (k: keyof typeof form, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      if (creating) {
        const res = await fetch("/api/v1/merchant/businesses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            nameKo: form.nameKo.trim() || undefined,
            category: form.category.trim() || "korean",
            area: form.area.trim() || "busan",
            address: form.address.trim(),
            phone: form.phone.trim() || undefined,
            website: form.website.trim() || undefined,
            imageUrl: form.image.trim() || undefined,
            description: form.description.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Create failed");
        setCreating(false);
        setSelected(data.business.id);
        setNotice(t("meditor.saved"));
        onChanged();
      } else {
        const res = await fetch(`/api/v1/merchant/businesses/${selected}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name.trim(),
            nameKo: form.nameKo.trim(),
            category: form.category.trim(),
            area: form.area.trim(),
            address: form.address.trim(),
            phone: form.phone.trim(),
            website: form.website.trim(),
            imageUrl: form.image.trim(),
            description: form.description,
            attributes: {
              englishMenu: fromTri(form.englishMenu),
              foreignCard: fromTri(form.foreignCard),
              taxRefund: fromTri(form.taxRefund),
              supportedLanguages: form.languages
                .split(",")
                .map((l) => l.trim().toLowerCase())
                .filter(Boolean),
              reservationAvailable: form.reservable,
              priceMin: form.priceMin === "" ? null : Number(form.priceMin),
              priceMax: form.priceMax === "" ? null : Number(form.priceMax),
              businessHours: form.hours.trim() || null,
              closedDays: form.closed.trim() || null,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Save failed");
        setNotice(t("meditor.saved"));
        onChanged();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const addMenu = async () => {
    if (!selected || !newMenu.name.trim()) return;
    setError(null);
    try {
      const res = await fetch(`/api/v1/merchant/businesses/${selected}/menus`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newMenu.name.trim(),
          nameEn: newMenu.nameEn.trim() || null,
          price: newMenu.price === "" ? null : Number(newMenu.price),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Add failed");
      setNewMenu({ name: "", nameEn: "", price: "" });
      const r = await fetch(`/api/v1/businesses/${selected}`);
      const d = await r.json();
      if (d.business) setDetail(d.business);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Add failed");
    }
  };

  const removeMenu = async (menuId: string) => {
    if (!selected) return;
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/merchant/businesses/${selected}/menus?menu_id=${menuId}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error("Delete failed");
      const r = await fetch(`/api/v1/businesses/${selected}`);
      const d = await r.json();
      if (d.business) setDetail(d.business);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  };

  const generate = async () => {
    if (!selected) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/geo/describe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ business_id: selected, language: "en" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Generate failed");
      setDraft(`${data.description}\n\n[${data.provider}]`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generate failed");
    } finally {
      setGenerating(false);
    }
  };

  const triSelect = (value: TriState, onChange: (v: TriState) => void) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as TriState)}
      className={inputCls}
    >
      <option value="yes">{t("meditor.yes")}</option>
      <option value="no">{t("meditor.no")}</option>
      <option value="unknown">{t("meditor.unknown")}</option>
    </select>
  );

  return (
    <div className="mt-4 space-y-4">
      <div className="flex flex-wrap gap-3">
        <select
          value={creating ? "__new" : selected}
          onChange={(e) => {
            const v = e.target.value;
            setNotice(null);
            setError(null);
            setDraft(null);
            setDetail(null);
            setAgentUse([]);
            if (v === "__new") {
              setCreating(true);
              setSelected("");
              setForm({
                name: "",
                nameKo: "",
                category: "korean",
                area: "gwangalli",
                address: "",
                phone: "",
                website: "",
                image: "",
                description: "",
                englishMenu: "unknown",
                foreignCard: "unknown",
                taxRefund: "unknown",
                languages: "ko",
                reservable: false,
                priceMin: "",
                priceMax: "",
                hours: "",
                closed: "",
              });
            } else {
              setCreating(false);
              setSelected(v);
            }
          }}
          className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="">{t("meditor.select")}</option>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
          <option value="__new">{t("meditor.new")}</option>
        </select>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
          {notice}
        </p>
      )}

      {(selected || creating) && (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold">{t("meditor.profile")}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={t("meditor.name")}>
                <input value={form.name} onChange={(e) => set("name", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.nameKo")}>
                <input value={form.nameKo} onChange={(e) => set("nameKo", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.category")}>
                <input value={form.category} onChange={(e) => set("category", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.area")}>
                <input value={form.area} onChange={(e) => set("area", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.address")}>
                <input value={form.address} onChange={(e) => set("address", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.phone")}>
                <input value={form.phone} onChange={(e) => set("phone", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.website")}>
                <input value={form.website} onChange={(e) => set("website", e.target.value)} className={inputCls} />
              </Field>
              <Field label={t("meditor.image")}>
                <input value={form.image} onChange={(e) => set("image", e.target.value)} className={inputCls} />
              </Field>
            </div>
            <div className="mt-3">
              <Field label={t("meditor.description")}>
                <textarea
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                  rows={3}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </Field>
            </div>
          </div>

          {!creating && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold">{t("meditor.attrs")}</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Field label={t("fact.englishMenu")}>
                  {triSelect(form.englishMenu, (v) => set("englishMenu", v))}
                </Field>
                <Field label={t("fact.intlCards")}>
                  {triSelect(form.foreignCard, (v) => set("foreignCard", v))}
                </Field>
                <Field label={t("fact.taxRefund")}>
                  {triSelect(form.taxRefund, (v) => set("taxRefund", v))}
                </Field>
                <Field label={t("meditor.languages")}>
                  <input value={form.languages} onChange={(e) => set("languages", e.target.value)} className={inputCls} />
                </Field>
                <Field label={t("meditor.priceMin")}>
                  <input value={form.priceMin} onChange={(e) => set("priceMin", e.target.value)} inputMode="numeric" className={inputCls} />
                </Field>
                <Field label={t("meditor.priceMax")}>
                  <input value={form.priceMax} onChange={(e) => set("priceMax", e.target.value)} inputMode="numeric" className={inputCls} />
                </Field>
                <Field label={t("meditor.hours")}>
                  <input value={form.hours} onChange={(e) => set("hours", e.target.value)} className={inputCls} />
                </Field>
                <Field label={t("meditor.closed")}>
                  <input value={form.closed} onChange={(e) => set("closed", e.target.value)} className={inputCls} />
                </Field>
                <label className="flex items-end gap-2 pb-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={form.reservable}
                    onChange={(e) => set("reservable", e.target.checked)}
                    className="h-5 w-5"
                  />
                  {t("meditor.reservable")}
                </label>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="rounded-lg bg-teal-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? t("meditor.saving") : creating ? t("meditor.create") : t("meditor.save")}
            </button>
          </div>

          {!creating && detail && (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold">{t("meditor.menus")}</h3>
                <div className="mt-2 space-y-2">
                  {detail.menus.map((m, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span>
                        <span className="font-medium">{m.nameEn ?? m.name}</span>{" "}
                        <span className="text-slate-500">{m.name}</span>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="font-semibold">
                          {m.price != null ? `${m.price.toLocaleString()} KRW` : "—"}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const id = (m as unknown as { id?: string }).id;
                            if (id) void removeMenu(id);
                          }}
                          className="text-xs font-bold text-red-600 hover:underline"
                        >
                          {t("meditor.delete")}
                        </button>
                      </span>
                    </div>
                  ))}
                  {detail.menus.length === 0 && (
                    <p className="text-sm text-slate-500">—</p>
                  )}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_140px_auto]">
                  <input
                    value={newMenu.name}
                    onChange={(e) => setNewMenu({ ...newMenu, name: e.target.value })}
                    placeholder={t("meditor.menuName")}
                    className={inputCls}
                  />
                  <input
                    value={newMenu.nameEn}
                    onChange={(e) => setNewMenu({ ...newMenu, nameEn: e.target.value })}
                    placeholder={t("meditor.menuNameEn")}
                    className={inputCls}
                  />
                  <input
                    value={newMenu.price}
                    onChange={(e) => setNewMenu({ ...newMenu, price: e.target.value })}
                    placeholder={t("meditor.menuPrice")}
                    inputMode="numeric"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => void addMenu()}
                    className="rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold hover:bg-slate-50"
                  >
                    {t("meditor.addMenu")}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold">{t("meditor.geo")}</h3>
                <button
                  type="button"
                  onClick={() => void generate()}
                  disabled={generating}
                  className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {generating ? t("meditor.generating") : t("meditor.generate")}
                </button>
                {draft && (
                  <>
                    <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">{draft}</p>
                    <p className="mt-1 text-xs text-slate-500">{t("meditor.draftNote")}</p>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="font-bold">{t("meditor.agentUse")}</h3>
                {agentUse.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-500">{t("meditor.noAgentUse")}</p>
                ) : (
                  <div className="mt-2 space-y-1">
                    {agentUse.slice(0, 10).map((r) => (
                      <p key={r.id} className="font-mono text-xs text-slate-600">
                        {r.created_at.slice(0, 16).replace("T", " ")} · {r.tool_name} ·{" "}
                        {r.response_status}
                        {r.agent_identifier ? ` · ${r.agent_identifier}` : ""}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
