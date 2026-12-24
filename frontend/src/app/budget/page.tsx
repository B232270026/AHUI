"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
} from "recharts";

import {
  Wallet,
  Receipt,
  AlertTriangle,
} from "lucide-react";

import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import { toast } from "sonner";

interface Budget {
  month: string;
  monthly_budget: number;
  total_spent: number;
  remaining_budget: number;
  used_percentage: number | null;
  purchase_count: number;
  status: string;
}

interface Purchase {
  _id: string;
  product_name: string;
  quantity: number;
  total_price: number;
  created_at: string;
}

export default function BudgetPage() {
  const router = useRouter();

  const [budget, setBudget] = useState<Budget | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("month");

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

      try {
        const params = { household_id: id };

        const [b, p] = await Promise.all([
          api.get("/budgets", { params }),
          api.get("/purchases", { params }),
        ]);

        setBudget(b.data);
        setPurchases(p.data);

      } catch {
        setError(true);
        toast.error("Төсвийн мэдээлэл татаж чадсангүй");
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [router]);

  function localMonth(date: string) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Ulaanbaatar",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(new Date(date));

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;

    return `${year}-${month}`;
  }

  const visiblePurchases = purchases.filter(
    (purchase) =>
      filter === "all" ||
      localMonth(purchase.created_at) === budget?.month
  );

  const chartData = [
    {
      name: "Зарцуулсан",
      value: Math.max(0, budget?.total_spent ?? 0),
    },
    {
      name: "Үлдсэн",
      value: Math.max(0, budget?.remaining_budget ?? 0),
    },
  ];

  const chartTotal = chartData.reduce(
    (sum, item) => sum + item.value,
    0
  );

  if (loading) {
    return (
      <main className="auth-page">
        Мэдээлэл ачаалж байна...
      </main>
    );
  }

  if (error || !budget) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <p>Төсвийн мэдээлэл татаж чадсангүй.</p>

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
    <main className="max-w-4xl mx-auto px-5 py-8 pb-28">

      <header className="mb-6">
        <p className="text-xs font-bold tracking-widest text-[#b28a4d]">
          AHUI
        </p>

        <h1 className="text-2xl font-bold mt-2">
          Миний төсөв
        </h1>

        <p className="text-sm text-gray-500 mt-1">
          Хүнс, ахуйн хэрэглээний сарын зардал
        </p>
      </header>

      {/* Budget Chart */}

      <section className="bg-white rounded-3xl p-6 mb-6">

        <div className="flex justify-between items-center">
          <h2 className="font-bold">
            {budget.month}
          </h2>

          <Wallet size={22} />
        </div>

        <div className="relative h-64 mt-4">

          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={
                  chartTotal > 0
                    ? chartData
                    : [{ name: "Төсөвгүй", value: 1 }]
                }
                dataKey="value"
                innerRadius="72%"
                outerRadius="90%"
                startAngle={90}
                endAngle={-270}
                stroke="none"
                cornerRadius={6}
              >
                <Cell
                  fill={chartTotal > 0 ? "#293d34" : "#e8ece3"}
                />

                {chartTotal > 0 && (
                  <Cell fill="#e8ece3" />
                )}
              </Pie>
            </PieChart>
          </ResponsiveContainer>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-xs text-gray-500">
              Үлдсэн төсөв
            </p>

            <p className="text-2xl font-bold mt-2">
              {budget.remaining_budget.toLocaleString()} ₮
            </p>

            <p className="text-xs text-gray-500 mt-2">
              {budget.used_percentage === null
                ? "Төсөв тохируулаагүй"
                : `${budget.used_percentage}% зарцуулсан`}
            </p>
          </div>
        </div>

        <div className="flex justify-center gap-5 text-xs mb-6">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#293d34]" />
            Зарцуулсан
          </div>

          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#e8ece3]" />
            Үлдсэн
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-5">
          <div>
            <p className="text-xs text-gray-500">
              Нийт төсөв
            </p>

            <p className="text-xl font-bold mt-2">
              {budget.monthly_budget.toLocaleString()} ₮
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Зарцуулсан
            </p>

            <p className="text-xl font-bold mt-2">
              {budget.total_spent.toLocaleString()} ₮
            </p>
          </div>
        </div>

        {budget.remaining_budget < 0 && (
          <div className="bg-amber-50 rounded-xl p-4 mt-5 flex gap-2 text-sm text-amber-700">
            <AlertTriangle size={20} />

            Сарын төсөв{" "}
            {Math.abs(budget.remaining_budget).toLocaleString()} ₮-өөр хэтэрсэн байна.
          </div>
        )}
      </section>

      {/* Purchase History */}

      <section>
        <h2 className="text-lg font-bold mb-4">
          Худалдан авалтын түүх
        </h2>

        <div className="flex gap-2 mb-5">
          {[
            { label: "Энэ сар", value: "month" },
            { label: "Бүх түүх", value: "all" },
          ].map((item) => (
            <button
              key={item.value}
              onClick={() => setFilter(item.value)}
              className={`px-5 py-2 rounded-full text-sm ${
                filter === item.value
                  ? "bg-[#293d34] text-white"
                  : "bg-white text-gray-500"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">

          {visiblePurchases.length === 0 && (
            <div className="bg-white rounded-3xl p-8 text-center">
              <Receipt
                size={35}
                className="mx-auto text-[#a8b5a2] mb-3"
              />

              <p className="text-sm text-gray-500">
                Худалдан авалт бүртгэгдээгүй байна.
              </p>
            </div>
          )}

          {visiblePurchases.map((purchase) => (
            <article
              key={purchase._id}
              className="bg-white rounded-2xl p-4 flex items-center gap-3"
            >
              <div className="bg-[#f8f5ee] rounded-xl p-3">
                <Receipt size={23} />
              </div>

              <div className="flex-1">
                <h3 className="font-medium">
                  {purchase.product_name}
                </h3>

                <p className="text-xs text-gray-500 mt-1">
                  {new Date(purchase.created_at)
                    .toLocaleDateString("mn-MN", {
                      timeZone: "Asia/Ulaanbaatar",
                    })}
                </p>
              </div>

              <p className="font-bold">
                -{purchase.total_price.toLocaleString()} ₮
              </p>
            </article>
          ))}

        </div>
      </section>

      <BottomNav />
    </main>
  );
}
