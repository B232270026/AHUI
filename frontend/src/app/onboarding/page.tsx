"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { House, Users, Wallet, Minus, Plus } from "lucide-react";
import Logo from "@/components/Logo";
import api from "@/lib/api";
import { toast } from "sonner";

export default function Onboarding() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [members, setMembers] = useState(1);
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    if (!localStorage.getItem("access_token")) {
      router.replace("/login");
      return;
    }

    const monthlyBudget = Number(budget);
    if (!budget || !Number.isFinite(monthlyBudget) || monthlyBudget <= 0) {
      toast.error("Сарын төсвөө оруулна уу.");
      return;
    }

    setLoading(true);

    try {
      const response = await api.post("/households", {
        name,
        member_count: members,
        monthly_budget: monthlyBudget,
      });

      localStorage.setItem(
        "household_id",
        response.data._id
      );

      toast.success("Таны өрх бэлэн боллоо!");
      router.push("/dashboard");

    } catch {
      toast.error("Өрх үүсгэхэд алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">

        <div className="flex justify-center mb-4">
          <Logo />
        </div>

          <p className="text-xs text-[var(--color-brand-700)] font-bold mb-2">
          ӨРХИЙН ТОХИРГОО
        </p>

        <h1 className="text-2xl font-bold">
          Танай гэр бүлийг таньж мэдье
        </h1>

        <p className="text-sm text-gray-500 mt-2 mb-6">
          Таны өрхөд тохирсон зөвлөгөө гаргахад
          энэ мэдээллийг ашиглана.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">

          <label className="block">
            <span className="flex gap-2 items-center mb-2 text-sm">
              <House size={18} /> Өрхийн нэр
            </span>

            <input
              className="auth-input"
              placeholder="Манай гэр бүл"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>

          <div>
            <div className="flex gap-2 items-center text-sm mb-3">
              <Users size={18} />
              Өрхийн гишүүдийн тоо
            </div>

            <p className="text-xs text-gray-500 mb-3">
              Таныг нэг гишүүнээр тооцлоо. Шаардлагатай бол тоог өөрчилнө үү.
            </p>

            <div className="flex items-center justify-between bg-[var(--color-lavender-100)] rounded-2xl p-4">
              <button
                type="button"
                aria-label="Гишүүн хасах"
                onClick={() => setMembers(Math.max(1, members - 1))}
                className="bg-white rounded-full p-3"
              >
                <Minus size={20} />
              </button>

              <span className="text-3xl font-bold">
                {members}
              </span>

              <button
                type="button"
                aria-label="Гишүүн нэмэх"
                onClick={() => setMembers(members + 1)}
                className="bg-white rounded-full p-3"
              >
                <Plus size={20} />
              </button>
            </div>
          </div>

            <label className="block">
            <span className="flex gap-2 items-center mb-2 text-sm">
                <Wallet size={18} />
                Хүнс, ахуйн хэрэглээний сарын төсөв
            </span>

            <p className="text-xs text-gray-500 mb-3">
                Сард хүнс, ариун цэвэр болон ахуйн хэрэглээний
                бүтээгдэхүүнд зарцуулахаар төлөвлөсөн мөнгөн
                дүнгээ оруулна уу.
            </p>

            <input
                className="auth-input"
                type="number"
                min={1}
                step={1000}
                inputMode="numeric"
                placeholder="Сарын мөнгөн дүн"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                required
            />

            <p className="text-sm text-gray-500 mt-2">
                {budget ? `${Number(budget).toLocaleString("mn-MN")} ₮ / сар` : "Та өөрийн сарын төсвийг оруулна уу."}
            </p>
            </label>

          <button className="primary-button" disabled={loading}>
            {loading ? "Үүсгэж байна..." : "AHUI-г эхлүүлэх"}
          </button>
        </form>
        <div className="mt-6 border-t border-gray-200 pt-5">

        <p className="text-sm text-gray-500 text-center mb-3">
            Танай гэр бүл AHUI ашигладаг уу?
        </p>

        <button
            type="button"
            onClick={() => router.push("/family")}
            className="secondary-button"
        >
            Урилгын кодоор өрхөд нэгдэх
        </button>

        </div>
      </div>
    </main>
  );
}
