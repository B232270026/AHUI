"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ScanLine,
  Upload,
  Camera,
  Sparkles,
  CheckCircle,
  Loader2,
  Trash2,
  Plus,
  AlertTriangle,
  FileText,
} from "lucide-react";

import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import { toast } from "sonner";

interface ReceiptItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  full_quantity: number;
  total_price: number;
}

interface ExtractedItem {
  name: string;
  category: string;
  quantity: number;
  unit: string;
  package_size?: number | null;
  package_unit?: string | null;
  unit_price?: number | null;
  total_price?: number | null;
}

function normalizeItem(item: ExtractedItem): ReceiptItem {
  let quantity = item.quantity;
  let fullQuantity = item.quantity;
  let unit = item.unit?.toLowerCase().trim() || "";

  if (item.package_size && item.package_unit) {
    quantity = item.quantity * item.package_size;
    fullQuantity = item.package_size;
    unit = item.package_unit.toLowerCase().trim();
  }

  if (["kg", "кг"].includes(unit)) {
    quantity *= 1000;
    fullQuantity *= 1000;
    unit = "g";
  } else if (["l", "л", "литр"].includes(unit)) {
    quantity *= 1000;
    fullQuantity *= 1000;
    unit = "ml";
  } else if (["g", "гр", "г"].includes(unit)) {
    unit = "g";
  } else if (["ml", "мл"].includes(unit)) {
    unit = "ml";
  } else if (["pcs", "ш", "ширхэг"].includes(unit)) {
    unit = "pcs";
  } else {
    unit = "";
  }

  return {
    name: item.name,
    category: item.category || "Бусад",
    quantity,
    unit,
    full_quantity: fullQuantity,
    total_price:
      item.total_price ??
      (item.unit_price ?? 0) * item.quantity,
  };
}

export default function ReceiptPage() {
  const router = useRouter();

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const previewReader = useRef<FileReader | null>(null);

  const [receiptId, setReceiptId] = useState("");
  const [storeName, setStoreName] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [receiptTotal, setReceiptTotal] = useState(0);

  const [stage, setStage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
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

  }, [router]);

  function selectFile(selected: File | undefined) {
    if (!selected) return;

    if (selected.size > 10 * 1024 * 1024) {
      toast.error("Файл 10 MB-аас их байна");
      return;
    }

    previewReader.current?.abort();
    previewReader.current = null;
    setPreview("");

    if (selected.type.startsWith("image/")) {
      const reader = new FileReader();
      previewReader.current = reader;
      reader.onload = () => {
        if (previewReader.current === reader && typeof reader.result === "string") {
          setPreview(reader.result);
        }
      };
      reader.readAsDataURL(selected);
    }

    setFile(selected);
  }

  async function scanReceipt() {
    const householdId = localStorage.getItem("household_id");
    if (!file || !householdId) return;

    setLoading(true);

    try {
      const formData = new FormData();

      formData.append("household_id", householdId);
      formData.append("file", file);

      const response = await api.post(
        "/receipts/scan",
        formData
      );

      const receipt = response.data;
      const extracted = receipt.extracted_data;

      setReceiptId(receipt._id);
      setStoreName(extracted.store_name || "");
      setPurchaseDate(extracted.purchase_date || "");
      setWarnings(extracted.warnings || []);

      const normalized = extracted.items.map(
        normalizeItem
      );

      setItems(normalized);

      setReceiptTotal(
        extracted.total_amount ??
        normalized.reduce(
          (sum: number, item: ReceiptItem) =>
            sum + item.total_price,
          0
        )
      );

      setStage(1);

      toast.success("AI баримтыг уншиж дууслаа");

    } catch {
      toast.error("Баримт уншуулахад алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }

  function updateItem(
    index: number,
    field: keyof ReceiptItem,
    value: string | number
  ) {
    setItems((old) =>
      old.map((item, i) =>
        i === index
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  function addItem() {
    setItems((old) => [
      ...old,
      {
        name: "",
        category: "Хүнс",
        quantity: 1,
        unit: "pcs",
        full_quantity: 1,
        total_price: 0,
      },
    ]);
  }

  const total = items.reduce(
    (sum, item) => sum + item.total_price,
    0
  );

  async function confirmReceipt() {
    if (!purchaseDate) {
      toast.error("Худалдан авалтын огноо оруулна уу");
      return;
    }

    if (
      items.length === 0 ||
      items.some(
        (item) =>
          !item.name.trim() ||
          !["g", "ml", "pcs"].includes(item.unit) ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.full_quantity) ||
          item.full_quantity <= 0 ||
          !Number.isFinite(item.total_price) ||
          item.total_price < 0
      )
    ) {
      toast.error("Бүтээгдэхүүний мэдээллийг шалгана уу");
      return;
    }

    if (Math.abs(total - receiptTotal) > 0.01) {
      toast.error("Бүтээгдэхүүний үнэ баримтын нийт дүнтэй зөрж байна");
      return;
    }

    setLoading(true);

    try {
      await api.post(
        `/receipts/${receiptId}/confirm`,
        {
          purchase_date: purchaseDate,
          items,
          total_amount: receiptTotal,
        }
      );

      setConfirmed(true);
      setStage(2);

      toast.success("Худалдан авалт бүртгэгдлээ");

    } catch {
      toast.error("Баримт баталгаажуулахад алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    previewReader.current?.abort();
    previewReader.current = null;
    setFile(null);
    setPreview("");
    setItems([]);
    setWarnings([]);
    setReceiptId("");
    setStoreName("");
    setPurchaseDate("");
    setReceiptTotal(0);
    setConfirmed(false);
    setStage(0);
  }

  return (
    <main className="max-w-3xl mx-auto px-5 py-8 pb-28">

      <header className="mb-6">
        <p className="text-xs font-bold tracking-widest text-[#b28a4d]">
          AHUI
        </p>

        <h1 className="text-2xl font-bold mt-2">
          AI баримт уншуулах
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Худалдан авалтаа автоматаар бүртгээрэй.
        </p>
      </header>

      {/* Steps */}

      <div className="grid grid-cols-3 gap-2 mb-6">
        {[
          "Баримт оруулах",
          "Мэдээлэл шалгах",
          "Баталгаажуулах",
        ].map((label, index) => (
          <div key={label}>
            <div
              className={`h-1 rounded-full mb-2 ${
                stage >= index
                  ? "bg-[#293d34]"
                  : "bg-gray-200"
              }`}
            />

            <p className="text-xs text-gray-500">
              {label}
            </p>
          </div>
        ))}
      </div>

      {/* STEP 1: Upload */}

      {stage === 0 && (
        <section className="bg-white rounded-3xl p-6">

          <div className="border-2 border-dashed
                          border-[#a8b5a2] rounded-3xl
                          p-6 text-center">

            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Баримтын зураг"
                className="max-h-72 mx-auto rounded-xl object-contain"
              />
            ) : (
              <div className="bg-[#e8ece3] rounded-full
                              w-20 h-20 mx-auto flex
                              items-center justify-center">
                {file ? (
                  <FileText size={35} />
                ) : (
                  <ScanLine size={35} />
                )}
              </div>
            )}

            <h2 className="font-bold mt-4">
              {file ? file.name : "Баримтаа оруулна уу"}
            </h2>

            <p className="text-xs text-gray-500 mt-2">
              JPG, PNG, WEBP, PDF · 10 MB хүртэл
            </p>

            <label className="secondary-button flex
                              justify-center items-center
                              gap-2 mt-5 cursor-pointer">

              <Upload size={18} />
              Файл сонгох

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                disabled={loading}
                onChange={(e) =>
                  selectFile(e.target.files?.[0])
                }
              />
            </label>

            <label className="secondary-button flex
                              justify-center items-center
                              gap-2 mt-3 cursor-pointer">

              <Camera size={18} />
              Зураг авах

              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={loading}
                onChange={(e) =>
                  selectFile(e.target.files?.[0])
                }
              />
            </label>

          </div>

          <button
            disabled={!file || loading}
            onClick={scanReceipt}
            className="primary-button mt-5 flex
                       items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 size={20} className="animate-spin" />
            ) : (
              <Sparkles size={20} />
            )}

            {loading
              ? "AI баримтыг уншиж байна..."
              : "AI-аар уншуулах"}
          </button>

          <p className="text-xs text-gray-400 mt-4 text-center">
            Баримтыг Google Gemini AI руу илгээж
            боловсруулна. Хувийн нууц мэдээлэлтэй
            баримт оруулахгүй байхыг зөвлөж байна.
          </p>

        </section>
      )}

      {/* STEP 2: Review */}

      {stage === 1 && (
        <div className="space-y-4">

          <section className="bg-[#e8ece3] rounded-3xl p-5">
            <div className="flex items-center gap-2">
              <Sparkles size={22} color="#b28a4d" />

              <h2 className="font-bold">
                AI таньсан мэдээлэл
              </h2>
            </div>

            <p className="text-sm mt-3">
              Бүтээгдэхүүний нэр, хэмжээ, нэгж,
              үнийг шалгаад баталгаажуулна уу.
            </p>
          </section>

          <section className="bg-white rounded-3xl p-5">
            <p className="text-sm text-gray-500">
              Дэлгүүр
            </p>

            <h2 className="font-bold mt-1">
              {storeName || "Тодорхойгүй"}
            </h2>

            <label className="block text-sm mt-4">
              Худалдан авалтын огноо

              <input
                type="date"
                className="auth-input mt-2"
                value={purchaseDate}
                disabled={loading}
                onChange={(e) =>
                  setPurchaseDate(e.target.value)
                }
              />
            </label>
          </section>

          <section className="bg-amber-50 rounded-2xl p-4">
            <div className="flex gap-2 items-center">
              <AlertTriangle
                size={18}
                className="text-amber-700"
              />

              <p className="text-sm font-bold">
                Мэдээллээ шалгана уу
              </p>
            </div>

            <p className="text-xs mt-2">
              AI жин, ширхэг болон савлагааны
              хэмжээг андуурч болзошгүй.
            </p>

            {warnings.map((warning, index) => (
              <p key={index} className="text-xs mt-2">
                • {warning}
              </p>
            ))}
          </section>

          {items.map((item, index) => (
            <article
              key={index}
              className="bg-white rounded-3xl p-5"
            >
              <div className="flex justify-between mb-4">
                <h3 className="font-bold">
                  Бүтээгдэхүүн {index + 1}
                </h3>

                <button
                  disabled={loading}
                  aria-label="Устгах"
                  onClick={() =>
                    setItems((old) =>
                      old.filter((_, i) => i !== index)
                    )
                  }
                >
                  <Trash2
                    size={18}
                    className="text-gray-400"
                  />
                </button>
              </div>

              <fieldset
                disabled={loading}
                className="space-y-3"
              >
                <label className="block text-sm">
                  Нэр

                  <input
                    className="auth-input mt-2"
                    value={item.name}
                    onChange={(e) =>
                      updateItem(
                        index,
                        "name",
                        e.target.value
                      )
                    }
                  />
                </label>

                <label className="block text-sm">
                  Ангилал

                  <input
                    className="auth-input mt-2"
                    value={item.category}
                    onChange={(e) =>
                      updateItem(
                        index,
                        "category",
                        e.target.value
                      )
                    }
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm">
                    Худалдаж авсан хэмжээ

                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      className="auth-input mt-2"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(
                          index,
                          "quantity",
                          Number(e.target.value)
                        )
                      }
                    />
                  </label>

                  <label className="text-sm">
                    Хэмжих нэгж

                    <select
                      className="auth-input mt-2"
                      value={item.unit}
                      onChange={(e) =>
                        updateItem(
                          index,
                          "unit",
                          e.target.value
                        )
                      }
                    >
                      <option value="">
                        Нэгж сонгох
                      </option>
                      <option value="g">Грамм</option>
                      <option value="ml">Миллилитр</option>
                      <option value="pcs">Ширхэг</option>
                    </select>
                  </label>

                  <label className="text-sm">
                    Бүтэн нөөцийн хэмжээ

                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      className="auth-input mt-2"
                      value={item.full_quantity}
                      onChange={(e) =>
                        updateItem(
                          index,
                          "full_quantity",
                          Number(e.target.value)
                        )
                      }
                    />
                  </label>

                  <label className="text-sm">
                    Нийт үнэ (₮)

                    <input
                      type="number"
                      min={0}
                      step="any"
                      className="auth-input mt-2"
                      value={item.total_price}
                      onChange={(e) =>
                        updateItem(
                          index,
                          "total_price",
                          Number(e.target.value)
                        )
                      }
                    />
                  </label>
                </div>
              </fieldset>
            </article>
          ))}

          <button
            disabled={loading}
            onClick={addItem}
            className="secondary-button flex
                       justify-center items-center gap-2"
          >
            <Plus size={18} />
            Бүтээгдэхүүн нэмэх
          </button>

          <section className="bg-[#293d34] text-white
                              rounded-3xl p-6">

            <p className="text-sm text-[#c9d4c6]">
              Бүтээгдэхүүний нийт үнэ
            </p>

            <h2 className="text-3xl font-bold mt-2">
              {total.toLocaleString()} ₮
            </h2>

            <label className="block text-sm mt-4">
              Баримтын нийт дүн (₮)

              <input
                type="number"
                min={0}
                step="any"
                disabled={loading}
                value={receiptTotal}
                onChange={(e) =>
                  setReceiptTotal(Number(e.target.value))
                }
                className="auth-input text-[#293d34] mt-2"
              />
            </label>

            {Math.abs(total - receiptTotal) > 0.01 && (
              <p className="text-sm text-amber-300 mt-3">
                Нийт дүн зөрж байна. Үнийг шалгана уу.
              </p>
            )}

            <button
              disabled={loading}
              onClick={confirmReceipt}
              className="w-full bg-white text-[#293d34]
                         rounded-xl p-4 font-bold mt-5
                         disabled:opacity-50"
            >
              {loading
                ? "Баталгаажуулж байна..."
                : "Баталгаажуулах"}
            </button>

          </section>

          <button
            disabled={loading}
            onClick={reset}
            className="secondary-button"
          >
            Цуцлах
          </button>

        </div>
      )}

      {/* STEP 3: Success */}

      {stage === 2 && confirmed && (
        <section className="bg-white rounded-3xl
                            p-8 text-center">

          <CheckCircle
            size={65}
            className="mx-auto text-[#789c80]"
          />

          <h2 className="text-2xl font-bold mt-5">
            Амжилттай бүртгэгдлээ!
          </h2>

          <p className="text-sm text-gray-500 mt-3">
            Таны бүтээгдэхүүний нөөц болон
            худалдан авалтын мэдээлэл шинэчлэгдлээ.
          </p>

          <div className="bg-[#f8f5ee] rounded-2xl p-5 mt-6">
            <p className="text-sm text-gray-500">
              Бүртгэгдсэн зарлага
            </p>

            <p className="text-3xl font-bold mt-2">
              {receiptTotal.toLocaleString()} ₮
            </p>

            <p className="text-sm mt-2">
              {items.length} бүтээгдэхүүн
            </p>

            <p className="text-xs text-gray-500 mt-2">
              Худалдан авсан огноо: {purchaseDate}
            </p>
          </div>

          <button
            onClick={() => router.push("/inventory")}
            className="primary-button mt-6"
          >
            Нөөцөө харах
          </button>

          <button
            onClick={() => router.push("/budget")}
            className="secondary-button mt-3"
          >
            Төсвөө харах
          </button>

          <button
            onClick={() => router.push("/dashboard")}
            className="secondary-button mt-3"
          >
            Нүүр хуудас
          </button>

          <button
            onClick={reset}
            className="text-sm underline mt-5"
          >
            Дахин баримт уншуулах
          </button>

        </section>
      )}

      <BottomNav />

    </main>
  );
}
