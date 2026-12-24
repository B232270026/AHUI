"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Sparkles,
  Users,
  Wallet,
  Package,
  Bell,
  RefreshCw,
  Loader2,
  ShoppingCart,
  ShieldCheck,
  ScanLine,
  ArrowRight,
} from "lucide-react";

import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import { toast } from "sonner";

interface Household {
  _id: string;
  name: string;
  member_count: number;
}

interface Budget {
  monthly_budget: number;
  total_spent: number;
  remaining_budget: number;
}

interface Reminder {
  product_name: string;
  message: string;
  priority: string;
}

interface Product {
  _id: string;
  consumption_prediction?: {
    history_count?: number;
    prediction_status?: string;
  };
}

export default function AssistantPage() {
  const router = useRouter();

  const [householdId, setHouseholdId] = useState("");
  const [household, setHousehold] =
    useState<Household | null>(null);

  const [budget, setBudget] = useState<Budget | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [advice, setAdvice] = useState("");

  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("");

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
        const params = { household_id: id };

        const [h, b, p, r] = await Promise.all([
          api.get("/households"),
          api.get("/budgets", { params }),
          api.get("/products", { params }),
          api.get("/reminders", { params }),
        ]);

        const currentHousehold = h.data.find(
          (item: Household) => item._id === id
        );

        if (!currentHousehold) {
          throw new Error("Household not found");
        }

        setHousehold(currentHousehold);
        setBudget(b.data);
        setProducts(Array.isArray(p.data) ? p.data : []);
        setReminders(r.data.reminders);

      } catch {
        setError(true);
        toast.error("Өрхийн мэдээлэл татаж чадсангүй");
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [router]);

  async function generateAdvice() {
    if (!householdId || analyzing) return;

    setAnalyzing(true);

    try {
      const params = { household_id: householdId };

      const response = await api.post(
        "/agent/analyze",
        null,
        { params }
      );

      if (
        typeof response.data.advice !== "string" ||
        !response.data.advice.trim()
      ) {
        throw new Error("Empty AI response");
      }

      setAdvice(response.data.advice);

      setLastUpdated(
        new Date().toLocaleString("mn-MN", {
          timeZone: "Asia/Ulaanbaatar",
        })
      );

      toast.success("AI зөвлөгөө бэлэн боллоо");

      // Дэлгэцийн мэдээллийг шинэчлэх
      try {
        const [b, p, r] = await Promise.all([
          api.get("/budgets", { params }),
          api.get("/products", { params }),
          api.get("/reminders", { params }),
        ]);

        setBudget(b.data);
        setProducts(Array.isArray(p.data) ? p.data : []);
        setReminders(r.data.reminders);
      } catch {
        toast.warning("Зөвлөгөө бэлэн болсон ч дэлгэцийн мэдээлэл шинэчлэгдсэнгүй");
      }

    } catch {
      toast.error("AI зөвлөгөө гаргахад алдаа гарлаа");
    } finally {
      setAnalyzing(false);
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

  if (error) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <p>Өрхийн мэдээлэл татаж чадсангүй.</p>

          <button
            className="primary-button mt-4"
            onClick={() => window.location.reload()}
          >
            Дахин оролдох
          </button>

          <button
            className="secondary-button mt-3"
            onClick={() => router.push("/dashboard")}
          >
            Нүүр хуудас
          </button>
        </div>
      </main>
    );
  }

  const stats = [
    {
      icon: Users,
      label: "Өрхийн гишүүд",
      value: `${household?.member_count ?? 0} хүн`,
    },
    {
      icon: Wallet,
      label: "Үлдсэн төсөв",
      value: `${(budget?.remaining_budget ?? 0).toLocaleString("mn-MN", { maximumFractionDigits: 0 })} ₮`,
    },
    {
      icon: Package,
      label: "Бүтээгдэхүүн",
      value: `${products.length} төрөл`,
    },
    {
      icon: Bell,
      label: "Сануулга",
      value: reminders.length,
    },
  ];

  return (
    <main className="max-w-3xl mx-auto px-5 py-8 pb-28">

      {/* Header */}

      <header className="flex items-center justify-between">
        <button
          onClick={() => router.push("/dashboard")}
          className="bg-white rounded-full p-3"
          aria-label="Буцах"
        >
          <ArrowLeft size={22} />
        </button>

        <p className="text-xs font-bold tracking-widest text-[#b28a4d]">
          AHUI AI
        </p>
      </header>

      {/* AI Introduction */}

      <section className="text-center py-8">
        <div className="w-24 h-24 mx-auto bg-[#e8ece3]
                        rounded-full flex items-center
                        justify-center">

          <Sparkles size={45} color="#b28a4d" />

        </div>

        <h1 className="text-3xl font-bold mt-5">
          Таны AI туслах
        </h1>

        <p className="text-sm text-gray-500 mt-3">
          {household?.name} өрхөд тохирсон
          ухаалаг зөвлөгөө
        </p>
      </section>

      {/* Household Summary */}

      <div className="grid grid-cols-2 gap-3 mb-6">

        {stats.map(({ icon: Icon, label, value }) => (
          <div
            key={label}
            className="bg-white rounded-2xl p-5"
          >
            <Icon size={23} />

            <p className="text-xs text-gray-500 mt-3">
              {label}
            </p>

            <p className="text-xl font-bold mt-2">
              {value}
            </p>
          </div>
        ))}

      </div>

      {products.length === 0 ? (
        <section className="bg-white rounded-2xl p-5 mb-6 border border-[var(--color-border)]">
          <h2 className="font-semibold">Эхлэхэд туслах нь</h2>
          <p className="text-sm text-gray-600 mt-2 leading-6">
            Одоогоор барааны нөөц бүртгэгдээгүй тул AHUI хэрэглээг тооцоолж, дуусах хугацааг таамаглах боломжгүй байна. Бодит үлдэгдлээ нэмэх эсвэл худалдан авалтын баримтаа бүртгүүлээрэй.
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <button type="button" onClick={() => router.push("/inventory")} className="primary-button inline-flex items-center gap-2">
              <Package size={18} /> Нөөц нэмэх <ArrowRight size={16} />
            </button>
            <button type="button" onClick={() => router.push("/receipt")} className="secondary-button inline-flex items-center gap-2">
              <ScanLine size={18} /> Баримт бүртгэх
            </button>
          </div>
        </section>
      ) : products.some((product) => product.consumption_prediction?.prediction_status !== "estimated") ? (
        <section className="bg-white rounded-2xl p-5 mb-6 border border-[var(--color-border)]">
          <h2 className="font-semibold">Хэрэглээний мэдээллээ бүрдүүлээрэй</h2>
          <p className="text-sm text-gray-600 mt-2 leading-6">
            Зарим бараанд дуусах хугацааг тооцоход хангалттай хэрэглээний бүртгэл алга. Үлдэгдлээ бодитоор шинэчилж байгаарай; мэдээлэл цугларсны дараа таамаг гарна.
          </p>
          <button type="button" onClick={() => router.push("/inventory")} className="secondary-button mt-4 inline-flex items-center gap-2">
            Нөөцөө шалгах <ArrowRight size={16} />
          </button>
        </section>
      ) : null}

      {/* Reminders */}

      {reminders.length > 0 && (
        <section className="bg-amber-50 rounded-3xl p-5 mb-6">

          <div className="flex items-center gap-2">
            <Bell size={20} className="text-amber-700" />

            <h2 className="font-bold">
              Анхаарах бүтээгдэхүүн
            </h2>
          </div>

          <div className="space-y-3 mt-4">

            {reminders.map((item, index) => (
              <div
                key={index}
                className="bg-white rounded-xl p-3"
              >
                <p className="font-medium text-sm">
                  {item.product_name}
                </p>

                <p className="text-xs text-gray-500 mt-1">
                  {item.message}
                </p>
              </div>
            ))}

          </div>

        </section>
      )}

      {reminders.length === 0 && products.length > 0 && (
        <p className="text-sm text-gray-600 mb-6">
          Одоогоор худалдан авах сануулга алга. Энэ нь бүх бараа удаан хугацаанд хүрэлцэнэ гэсэн баталгаа биш; бүртгэсэн үлдэгдлээ үе үе шалгаарай.
        </p>
      )}

      {/* AI Advice */}

      <section className="bg-white rounded-3xl p-6 mb-5">

        <div className="flex items-center gap-3">

          <div className="bg-[#f8f5ee] rounded-xl p-3">
            <Sparkles size={24} color="#b28a4d" />
          </div>

          <div>
            <h2 className="font-bold">
              AHUI-ийн зөвлөгөө
            </h2>

            <p className="text-xs text-gray-500">
              Таны өрхийн мэдээлэлд тулгуурласан зөвлөгөө
            </p>
          </div>

        </div>

        {analyzing ? (
          <div className="py-10 text-center">

            <Loader2
              size={35}
              className="animate-spin mx-auto text-[#b28a4d]"
            />

            <p className="font-medium mt-4">
              AI таны өрхийн мэдээллийг шинжилж байна...
            </p>

            <p className="text-xs text-gray-500 mt-2">
              Нөөц, төсөв болон худалдан авалтын
              хэрэгцээг боловсруулж байна.
            </p>

          </div>
        ) : advice ? (
          <div className="mt-6">

            <div className="whitespace-pre-wrap
                            text-sm leading-7">
              {advice}
            </div>

            <p className="text-xs text-gray-400 mt-5">
              Шинэчилсэн: {lastUpdated}
            </p>

          </div>
        ) : (
          <div className="py-8 text-center">

            <p className="text-sm text-gray-500 leading-6">
              Таны өрхийн нөөц, төсөв, гишүүдийн тоо
              болон худалдан авах хэрэгцээнд үндэслэн
              хувийн зөвлөгөө боловсруулна.
            </p>

          </div>
        )}

        <button
          onClick={generateAdvice}
          disabled={analyzing}
          className="primary-button mt-4 flex
                     items-center justify-center gap-2"
        >
          {analyzing ? (
            <Loader2 size={20} className="animate-spin" />
          ) : advice ? (
            <RefreshCw size={20} />
          ) : (
            <Sparkles size={20} />
          )}

          {analyzing
            ? "Шинжилж байна..."
            : advice
            ? "Зөвлөгөө шинэчлэх"
            : "AI зөвлөгөө авах"}
        </button>

      </section>

      {/* Shortcuts */}

      <div className="grid grid-cols-2 gap-3 mb-6">

        <button
          onClick={() => router.push("/shopping")}
          className="bg-white rounded-2xl p-5 text-left"
        >
          <ShoppingCart size={24} />

          <p className="font-medium text-sm mt-3">
            Авах жагсаалт
          </p>

          <p className="text-xs text-gray-500 mt-1">
            Худалдан авалтаа төлөвлөх
          </p>
        </button>

        <button
          onClick={() => router.push("/budget")}
          className="bg-white rounded-2xl p-5 text-left"
        >
          <Wallet size={24} />

          <p className="font-medium text-sm mt-3">
            Миний төсөв
          </p>

          <p className="text-xs text-gray-500 mt-1">
            Зарлагаа хянах
          </p>
        </button>

      </div>

      {/* AI Ethics */}

      <div className="flex gap-3 bg-[#e8ece3]
                      rounded-2xl p-4">

        <ShieldCheck size={23} className="shrink-0" />

        <p className="text-xs text-gray-600 leading-5">
          Зөвлөгөө боловсруулахад өрхийн хэрэглээ,
          нөөц, төсвийн мэдээллийг AI үйлчилгээ боловсруулна.
          Зөвлөгөө алдаатай байж
          болох тул эцсийн шийдвэрийг хэрэглэгч гаргана.
          AHUI автоматаар худалдан авалт хийхгүй.
        </p>

      </div>


      <BottomNav />

    </main>
  );
}
