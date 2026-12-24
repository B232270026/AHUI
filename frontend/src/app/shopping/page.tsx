"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";

import {
  ShoppingCart,
  Package,
  CheckCircle,
  AlertTriangle,
  ScanLine,
  Clock,
  Loader2,
  X,
} from "lucide-react";

import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import { toast } from "sonner";

interface ShoppingItem {
  product_id: string;
  name: string;
  category: string;
  current_quantity: number;
  needed_quantity: number;
  purchase_quantity: number;
  package_count: number;
  unit: string;
  estimated_price: number;
  price_known?: boolean;
  estimated_current_quantity?: number | null;
  quantity_basis?: "recorded" | "forecast";
  priority: string;
  purchase_priority?: "essential" | "regular" | "optional";
  status: string;
  message: string;
  estimated_days_remaining: number | null;
}

interface ShoppingData {
  items: ShoppingItem[];
  total_items: number;
  estimated_total: number;
  remaining_budget: number;
  within_budget: boolean;
  budget_estimate_complete?: boolean;
  unknown_price_items?: number;
}

const units: Record<string, string> = {
  g: "гр",
  ml: "мл",
  pcs: "ш",
};

function purchasePriorityLabel(item: ShoppingItem) {
  if (item.purchase_priority === "essential") return "Зайлшгүй хэрэгцээ";
  if (item.purchase_priority === "optional") return "Сонголтот";
  return item.priority === "high" ? "Нөөцөө шалгах" : "Төлөвлөх";
}

export default function ShoppingPage() {
  const router = useRouter();

  const [householdId, setHouseholdId] = useState("");
  const [data, setData] = useState<ShoppingData | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const [selected, setSelected] =
    useState<ShoppingItem | null>(null);

  const [quantity, setQuantity] = useState(0);
  const [price, setPrice] = useState(0);

  const loadData = useCallback(async (id: string) => {
    const response = await api.get("/shopping-list", {
      params: { household_id: id },
    });

    setData(response.data);
  }, []);

  useEffect(() => {
    async function initialize() {
      const token = localStorage.getItem("access_token");
      const id = localStorage.getItem("household_id");

      if (!token) {
        router.replace("/login");
        return;
      }

      if (!id) {
        router.replace("/onboarding");
        return;
      }

      setHouseholdId(id);

      try {
        await loadData(id);
      } catch {
        setError(true);
        toast.error("Жагсаалт татаж чадсангүй");
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [router, loadData]);

  function openPurchase(item: ShoppingItem) {
    setSelected(item);
    setQuantity(item.purchase_quantity);
    setPrice(item.estimated_price);
  }

  async function confirmPurchase() {
    if (!selected || saving) return;

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      toast.error("Хэмжээ болон үнээ шалгана уу");
      return;
    }

    // When the product has no known price, a zero-filled input must not be
    // accepted as a completed purchase: that would create a purchase record
    // with zero spend, so the monthly budget would appear unchanged.
    if (selected.price_known === false && price <= 0) {
      toast.error("Бодитоор төлсөн үнийг оруулна уу.");
      return;
    }

    setSaving(true);

    try {
      await api.post("/purchases", {
        household_id: householdId,
        product_id: selected.product_id,
        quantity,
        total_price: price,
      });
    } catch {
      toast.error(
        "Бүртгэл амжилтгүй. Дахин бүртгэхээс өмнө худалдан авалтын түүхээ шалгана уу."
      );
      setSaving(false);
      return;
    }

    setSelected(null);
    toast.success("Худалдан авалт бүртгэгдлээ");

    try {
      await loadData(householdId);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="auth-page">
        <Loader2 className="animate-spin mr-3" />
        Мэдээлэл ачаалж байна...
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <p>Жагсаалт татаж чадсангүй.</p>

          <button
            className="primary-button mt-4"
            onClick={() => window.location.reload()}
          >
            Дахин оролдох
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-5 py-8 pb-36">

      <header className="mb-6">
        <p className="text-xs font-bold tracking-widest text-[#7967ed]">
          AHUI
        </p>

        <h1 className="text-3xl font-extrabold tracking-tight mt-2">
          Худалдан авах жагсаалт
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Өрхийн бодит нөөц болон хэрэглээний таамаглалд
          тулгуурласан ухаалаг жагсаалт
        </p>
      </header>

      {/* Budget Summary */}

      <section className="bg-[#292542] text-white rounded-3xl p-6 mb-6">

        <div className="flex justify-between items-center">
          <p className="text-sm text-[#d9d3ea]">
            {data.budget_estimate_complete === false
              ? "Мэдэгдэж буй үнийн нийлбэр"
              : "Тооцоолсон нийт үнэ"}
          </p>

          <ShoppingCart size={24} />
        </div>

        <h2 className="text-3xl font-bold mt-3">
          {data.estimated_total.toLocaleString()} ₮
        </h2>

        <div className="border-t border-white/20 mt-5 pt-4 flex justify-between">
          <span className="text-sm">
            Үлдсэн төсөв
          </span>

          <span className="font-bold">
            {data.remaining_budget.toLocaleString()} ₮
          </span>
        </div>

        {data.budget_estimate_complete === false && (
          <p className="text-amber-200 text-xs mt-3">
            {data.unknown_price_items ?? "Зарим"} бүтээгдэхүүний үнэ тодорхойгүй. Нийт зардал, төсөвт багтах эсэх бүрэн тооцогдоогүй.
          </p>
        )}

        {!data.within_budget && (
          <div className="flex gap-2 mt-4 text-amber-300 text-sm">
            <AlertTriangle size={20} />

            Худалдан авах жагсаалт төсвөөс
            хэтэрч байна.
          </div>
        )}

      </section>

      <button
        onClick={() => router.push("/receipt")}
        className="secondary-button flex items-center justify-center gap-2 mb-6"
      >
        <ScanLine size={20} />
        Баримт уншуулах
      </button>

      <div className="bg-[#eee9ff] rounded-2xl p-4 mb-5 flex gap-3 items-start">
        <Clock size={20} className="shrink-0" />
        <div>
          <p className="font-bold text-sm">Хувьчилсан худалдан авалтын сануулга</p>
          <p className="text-xs text-gray-600 mt-2 leading-relaxed">
            Бүтээгдэхүүний нөөц болон өрхийн хэрэглээний таамаглалаар жагсаалт үүснэ.
            Таамагласан хугацаа нь бодит үлдэгдэл биш. Худалдан авалтыг та өөрөө баталгаажуулна.
          </p>
        </div>
      </div>

      <h2 className="font-bold mb-4">
        Авах бүтээгдэхүүн ({data.total_items})
      </h2>

      {data.items.length === 0 && (
        <div className="bg-white rounded-3xl p-10 text-center">

          <CheckCircle
            size={45}
            className="mx-auto text-[#9382ef] mb-4"
          />

          <h3 className="font-bold">
            Одоогоор авах зүйл байхгүй
          </h3>

          <p className="text-sm text-gray-500 mt-2">
            Нөөц багасах эсвэл удахгүй дуусахаар
            тооцоологдвол энд нэмэгдэнэ.
          </p>

        </div>
      )}

      <div className="space-y-4">

        {data.items.map((item) => (
          <article
            key={item.product_id}
            className="bg-white rounded-3xl p-5 border border-[#eeeaf5] shadow-sm"
          >

            <div className="flex items-start gap-3">

              <div className="bg-[#f5f2fc] rounded-xl p-3">
                <Package size={25} />
              </div>

              <div className="flex-1">
                <h3 className="font-bold">
                  {item.name}
                </h3>

                <span
                  className={`inline-block rounded-full px-3 py-1 mt-2 text-xs ${
                    item.purchase_priority === "essential" && item.priority === "high"
                      ? "bg-red-50 text-red-600"
                      : item.purchase_priority === "optional"
                        ? "bg-gray-100 text-gray-700"
                        : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {purchasePriorityLabel(item)}
                </span>
              </div>

              <p className="font-bold">
                {item.price_known === false
                  ? "Үнэ тодорхойгүй"
                  : item.estimated_price.toLocaleString() + " ₮"}
              </p>

            </div>

            <div className="bg-[#eee9ff] rounded-xl p-3 mt-4 flex gap-2">

              <Clock size={18} className="shrink-0" />

              <div>
                {item.current_quantity <= 0 ? (
                  <p className={`text-sm font-medium ${item.purchase_priority === "optional" ? "text-gray-700" : "text-red-700"}`}>
                    {item.purchase_priority === "optional"
                      ? "Үлдэгдэл дууссан. Дахин авах эсэхээ та өөрөө шийдээрэй."
                      : "Бүртгэгдсэн нөөц дууссан."}
                  </p>
                ) : item.estimated_days_remaining != null && Number.isFinite(item.estimated_days_remaining) ? (
                  <>
                    <p className="text-sm font-medium text-[#292542]">
                      {item.estimated_days_remaining <= 0
                        ? "Дууссан байж болзошгүй. Үлдэгдлээ шалгана уу."
                        : "Ойролцоогоор " + item.estimated_days_remaining + " хоногийн нөөцтэй"}
                    </p>
                    <p className="text-xs text-gray-600 mt-1">Өрхийн хэрэглээний таамаглал</p>
                    {item.estimated_days_remaining > 3 && (
                      <p className="text-xs text-gray-600 mt-1">{item.message}</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-sm">{item.message}</p>
                    <p className="text-xs text-gray-600 mt-1">Дуусах хугацааны тооцоо одоогоор байхгүй.</p>
                  </>
                )}
              </div>

            </div>

            <div className="bg-[#f5f2fc] rounded-xl p-4 mt-3 text-sm space-y-2">

              <p>
                Бүртгэгдсэн үлдэгдэл:{" "}
                {item.current_quantity}{" "}
                {units[item.unit] || item.unit}
              </p>

              {item.quantity_basis === "forecast" && item.estimated_current_quantity != null && (
                <div className="bg-white rounded-lg p-3">
                  <p className="font-medium">Таамагласан одоогийн нөөц: {item.estimated_current_quantity} {units[item.unit] || item.unit}</p>
                  <p className="text-xs text-gray-600 mt-1">Энэ нь бодит үлдэгдэл биш. Худалдан авахаасаа өмнө нөөцөө шалгаж шинэчилнэ үү.</p>
                  <button className="text-xs font-bold underline mt-2" onClick={() => router.push("/inventory")}>Үлдэгдэл шинэчлэх</button>
                </div>
              )}

              <p>
                {item.quantity_basis === "forecast" ? "Таамгаар нөхөх хэмжээ:" : "Нөхөх хэмжээ:"}{" "}
                {item.needed_quantity}{" "}
                {units[item.unit] || item.unit}
              </p>

              <p className="font-medium">
                Санал болгож буй худалдан авалт:{" "}
                {item.package_count} савлагаа
              </p>

              <p>
                Нийт хэмжээ:{" "}
                {item.purchase_quantity}{" "}
                {units[item.unit] || item.unit}
              </p>

            </div>

            <button
              onClick={() => openPurchase(item)}
              className="secondary-button mt-4 flex items-center justify-center gap-2"
            >
              <CheckCircle size={19} />
              Худалдаж авсан
            </button>

          </article>
        ))}

      </div>

      {/* Purchase Modal */}

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">

          <div className="bg-white rounded-3xl p-6 w-full max-w-md">

            <div className="flex justify-between items-center mb-5">

              <h2 className="text-xl font-bold">
                Худалдан авалт
              </h2>

              <button
                disabled={saving}
                onClick={() => setSelected(null)}
                aria-label="Хаах"
              >
                <X size={23} />
              </button>

            </div>

            <p className="font-medium mb-5">
              {selected.name}
            </p>

            <label className="block text-sm mb-4">
              Худалдаж авсан хэмжээ
              ({units[selected.unit] || selected.unit})

              <input
                type="number"
                min="0.01"
                step="any"
                className="auth-input mt-2"
                value={quantity}
                onChange={(e) =>
                  setQuantity(Number(e.target.value))
                }
              />
            </label>

            <label className="block text-sm mb-4">
              Бодитоор төлсөн үнэ (₮)
              {selected.price_known === false && (
                <span className="block text-xs text-amber-700 mt-1">Бүтээгдэхүүний үнэ урьдчилан тодорхойгүй. Төлсөн дүнгээ оруулна уу.</span>
              )}

              <input
                type="number"
                min={0}
                step="any"
                className="auth-input mt-2"
                value={price}
                onChange={(e) =>
                  setPrice(Number(e.target.value))
                }
              />
            </label>

            {selected.quantity_basis === "forecast" && (
              <p className="text-xs text-amber-700 mb-3">
                Бүртгэлийн үлдэгдэл бодит нөөцөөс зөрж байж болно. Худалдаж авсан хэмжээг баталгаажуулахын өмнө үлдэгдлээ шалгана уу.
              </p>
            )}

            <div className="bg-[#f5f2fc] rounded-xl p-4 mb-5 text-sm">

              <p>
                Бүртгэлийн шинэ үлдэгдэл:{" "}
                {Number(
                  (selected.current_quantity + quantity)
                    .toFixed(2)
                )}{" "}
                {units[selected.unit] || selected.unit}
              </p>

              <p className="mt-2">
                Үлдэх төсөв:{" "}
                {(data.remaining_budget - price)
                  .toLocaleString()} ₮
              </p>

            </div>

            <button
              disabled={saving}
              onClick={confirmPurchase}
              className="primary-button"
            >
              {saving
                ? "Бүртгэж байна..."
                : "Баталгаажуулах"}
            </button>

          </div>
        </div>
      )}

      <BottomNav />

    </main>
  );
}
