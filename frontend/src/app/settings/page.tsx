"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  User,
  Bell,
  House,
  Users,
  Wallet,
  Save,
  LogOut,
  ShieldCheck,
  ChartNoAxesCombined,
  ChevronRight,
  Loader2,
} from "lucide-react";

import { toast } from "sonner";
import api from "@/lib/api";
import BottomNav from "@/components/BottomNav";
import NotificationSettings from "@/components/NotificationSettings";

interface Household {
  _id: string;
  name: string;
  owner_id: string;
  member_count: number;
  monthly_budget: number;
}

interface CurrentUser {
  id: string;
  name: string;
  email: string;
}

export default function SettingsPage() {
  const router = useRouter();

  const [user, setUser] = useState<CurrentUser | null>(null);
  const [household, setHousehold] = useState<Household | null>(null);

  const [name, setName] = useState("");
  const [memberCount, setMemberCount] = useState(1);
  const [monthlyBudget, setMonthlyBudget] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      const token = localStorage.getItem("access_token");
      const householdId = localStorage.getItem("household_id");
      const storedUser = localStorage.getItem("user");

      if (!token) {
        router.replace("/login");
        return;
      }

      if (!householdId) {
        router.replace("/onboarding");
        return;
      }

      try {
        if (storedUser) {
          setUser(JSON.parse(storedUser));
        }

        const response = await api.get(
          `/households/${householdId}`
        );

        const data = response.data;

        setHousehold(data);
        setName(data.name);
        setMemberCount(data.member_count);
        setMonthlyBudget(data.monthly_budget);
      } catch (error) {
        console.error(error);
        toast.error("Тохиргоо ачаалж чадсангүй");
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, [router]);

  const isOwner =
    !!user &&
    !!household &&
    String(user.id) === String(household.owner_id);

  const hasChanges =
    !!household &&
    (
      name !== household.name ||
      memberCount !== household.member_count ||
      monthlyBudget !== household.monthly_budget
    );

  async function saveSettings() {
    if (!household || !isOwner || saving) return;

    if (!name.trim() || name.trim().length > 100) {
      toast.error("Өрхийн нэрээ зөв оруулна уу");
      return;
    }

    if (!Number.isInteger(memberCount) || memberCount < 1) {
      toast.error("Гишүүдийн тоо 1-ээс бага байж болохгүй");
      return;
    }

    if (!Number.isFinite(monthlyBudget) || monthlyBudget < 0) {
      toast.error("Төсвийн дүнгээ зөв оруулна уу");
      return;
    }

    setSaving(true);

    try {
      await api.patch(
        `/households/${household._id}`,
        {
          name: name.trim(),
          member_count: memberCount,
          monthly_budget: monthlyBudget,
        }
      );

      const response = await api.get(
        `/households/${household._id}`
      );

      const data = response.data;

      setHousehold(data);
      setName(data.name);
      setMemberCount(data.member_count);
      setMonthlyBudget(data.monthly_budget);

      toast.success("Тохиргоо хадгалагдлаа");
    } catch (error) {
      console.error(error);
      toast.error("Тохиргоо хадгалахад алдаа гарлаа");
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      if ("serviceWorker" in navigator) {
        const registration =
          await navigator.serviceWorker.getRegistration();

        const subscription =
          await registration?.pushManager.getSubscription();

        if (subscription) {
          await api.post("/notifications/unsubscribe", {
            endpoint: subscription.endpoint,
          });

          await subscription.unsubscribe();
        }
      }
    } catch (error) {
      console.error(error);

      toast.error(
        "Мэдэгдлийг салгаж чадсангүй. Дахин оролдоно уу."
      );

      setLoggingOut(false);
      return;
    }

    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    localStorage.removeItem("household_id");

    toast.success("Системээс гарлаа");

    router.replace("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f5ee]">
        <Loader2
          size={32}
          className="animate-spin text-[#293d34]"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8f5ee] text-[#293d34]">

      <main className="max-w-lg mx-auto px-5 pt-8 pb-32">

        {/* Header */}

        <header className="mb-7">
          <p className="text-sm text-gray-500">AHUI · Таны өрхийн орон зай</p>
          <h1 className="text-3xl font-bold mt-2">Профайл</h1>
          <p className="text-sm text-gray-500 mt-2">Бүртгэл, өрх болон мэдэгдлийн тохиргоогоо эндээс удирдаарай.</p>
        </header>

        {/* Profile */}

        <section aria-labelledby="profile-heading" className="bg-white rounded-3xl p-5 mb-8 border border-[#e8e5ed]">

          <div className="flex items-center gap-4">

            <div className="w-16 h-16 rounded-full bg-[#e8ece3] flex items-center justify-center">

              <span className="text-2xl font-bold">
                {user?.name?.charAt(0).toUpperCase() || "A"}
              </span>

            </div>

            <div className="flex-1 min-w-0">

              <h2 id="profile-heading" className="text-lg font-bold">
                {user?.name || "Хэрэглэгч"}
              </h2>

              <p className="text-sm text-gray-500 break-all">
                {user?.email}
              </p>

              <span className="inline-block mt-2 bg-[#e8ece3] px-3 py-1 rounded-full text-xs font-medium">
                {isOwner ? "Өрхийн эзэмшигч" : "Өрхийн гишүүн"}
              </span>

            </div>

            <User size={22} className="text-gray-400" />

          </div>

        </section>

        {/* Household settings */}

        <section aria-labelledby="household-heading" className="bg-white rounded-3xl p-5 mb-5 border border-[#e8e5ed]">

          <div className="flex items-center gap-3 mb-5">

            <div className="bg-[#e8ece3] p-3 rounded-xl">
              <House size={22} />
            </div>

            <div>
              <h2 id="household-heading" className="font-bold">
                Өрхийн мэдээлэл
              </h2>

              <p className="text-xs text-gray-500">
                Өрхийн үндсэн тохиргоо
              </p>
            </div>

          </div>

          {!isOwner && (
            <p className="bg-[#f8f5ee] rounded-xl p-3 text-xs mb-4">
              Зөвхөн өрхийн эзэмшигч мэдээллийг өөрчлөх боломжтой.
            </p>
          )}

          <div className="space-y-5">

            <div>
              <label
                htmlFor="household-name"
                className="block text-sm font-medium mb-2"
              >
                Өрхийн нэр
              </label>

              <input
                id="household-name"
                type="text"
                value={name}
                maxLength={100}
                disabled={!isOwner}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#293d34] disabled:bg-gray-50"
              />
            </div>

            <div>
              <label
                htmlFor="member-count"
                className="flex items-center gap-2 text-sm font-medium mb-2"
              >
                <Users size={16} />
                Өрхийн гишүүдийн тоо
              </label>

              <input
                id="member-count"
                type="number"
                min={1}
                step={1}
                value={memberCount}
                disabled={!isOwner}
                onChange={(e) =>
                  setMemberCount(Number(e.target.value))
                }
                className="w-full border border-gray-200 rounded-xl px-4 py-3 outline-none focus:border-[#293d34] disabled:bg-gray-50"
              />
            </div>

            <div>
              <label
                htmlFor="monthly-budget"
                className="flex items-center gap-2 text-sm font-medium mb-2"
              >
                <Wallet size={16} />
                Сарын төсөв
              </label>

              <div className="relative">

                <input
                  id="monthly-budget"
                  type="number"
                  min={0}
                  value={monthlyBudget}
                  disabled={!isOwner}
                  onChange={(e) =>
                    setMonthlyBudget(Number(e.target.value))
                  }
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 pr-12 outline-none focus:border-[#293d34] disabled:bg-gray-50"
                />

                <span className="absolute right-4 top-3 text-gray-500">
                  ₮
                </span>

              </div>

              <p className="text-xs text-gray-500 mt-2">
                {monthlyBudget.toLocaleString()} ₮ / сар
              </p>

            </div>

          </div>

          {isOwner && (
            <button
              onClick={saveSettings}
              disabled={!hasChanges || saving}
              className="w-full mt-6 bg-[#293d34] text-white rounded-xl py-3 flex items-center justify-center gap-2 disabled:opacity-40"
            >

              {saving ? (
                <Loader2
                  size={18}
                  className="animate-spin"
                />
              ) : (
                <Save size={18} />
              )}

              {saving ? "Хадгалж байна..." : "Хадгалах"}

            </button>
          )}

        </section>

        {/* Family */}

        <button
          aria-label="Гэр бүлийн гишүүдийг удирдах"
          onClick={() => router.push("/family")}
          className="w-full bg-white rounded-3xl p-5 mb-5 flex items-center gap-3 text-left"
        >

          <div className="bg-[#e8ece3] p-3 rounded-xl">
            <Users size={23} />
          </div>

          <div className="flex-1">

            <h2 className="font-bold">
              Гэр бүлийн гишүүд
            </h2>

            <p className="text-xs text-gray-500 mt-1">
              Гишүүн урих, өрхийн бүртгэл удирдах
            </p>

          </div>

          <ChevronRight size={20} />

        </button>

        {/* Push Notification */}

        <section aria-labelledby="notifications-heading" className="mb-8">
          <div className="flex items-center gap-2 mb-3 px-1">
            <Bell size={18} aria-hidden="true" />
            <h2 id="notifications-heading" className="font-bold">Мэдэгдэл</h2>
          </div>
          <p className="text-sm text-gray-500 mb-4 px-1">Сануулгын жагсаалт навигацийн хонхонд харагдана. Доорх тохиргоо нь төхөөрөмжийн push мэдэгдлийг удирдана.</p>
          <NotificationSettings />
        </section>

        {/* ML Analytics */}

        <section aria-labelledby="more-heading" className="mb-3">
        <h2 id="more-heading" className="font-bold mb-3 px-1">Нэмэлт</h2>
        <button
          onClick={() => router.push("/analytics")}
          className="w-full bg-white rounded-3xl p-5 mb-5 flex items-center gap-3 text-left"
        >

          <div className="bg-[#e8ece3] p-3 rounded-xl">
            <ChartNoAxesCombined size={23} />
          </div>

          <div className="flex-1">

            <h2 className="font-bold">
              AI / ML шинжилгээ
            </h2>

            <p className="text-xs text-gray-500 mt-1">
              Давтан худалдан авалтын загвар, үр дүн
            </p>

          </div>

          <ChevronRight size={20} />

        </button>

        {/* Privacy */}

        <section className="bg-white rounded-3xl p-5 mb-5 border border-[#e8e5ed]">

          <div className="flex items-center gap-3 mb-4">

            <div className="bg-[#e8ece3] p-3 rounded-xl">
              <ShieldCheck size={23} />
            </div>

            <div>

              <h2 className="font-bold">
                Нууцлал ба аюулгүй байдал
              </h2>

              <p className="text-xs text-gray-500">
                Таны мэдээллийн хамгаалалт
              </p>

            </div>

          </div>

          <div className="space-y-3 text-sm text-gray-600">

            <p>
              • Нууц үгийг hash хэлбэрээр хадгална.
            </p>

            <p>
              • Өрхийн мэдээлэлд зөвшөөрөгдсөн гишүүд хандана.
            </p>

            <p>
              • Баримт уншуулах үед мэдээллийг AI үйлчилгээгээр боловсруулна.
            </p>

            <p>
              • AI зөвлөгөө нь туслах зориулалттай бөгөөд худалдан авалтыг автоматаар хийхгүй.
            </p>

          </div>

        </section>
        </section>

        {/* Logout */}

        <button
          onClick={logout}
          disabled={loggingOut}
          className="w-full bg-red-50 text-red-600 rounded-2xl p-4 flex items-center justify-center gap-2 font-medium disabled:opacity-50"
        >

          {loggingOut ? (
            <Loader2
              size={20}
              className="animate-spin"
            />
          ) : (
            <LogOut size={20} />
          )}

          {loggingOut ? "Гарч байна..." : "Системээс гарах"}

        </button>

        <footer className="text-center mt-8">

          <p className="font-bold tracking-widest">
            <span className="text-[#b28a4d]">A</span>
            HU
            <span className="text-[#b28a4d]">I</span>
          </p>

          <p className="text-xs text-gray-400 mt-2">
            Version 1.0.0
          </p>

          <p className="text-xs text-gray-400 mt-1">
            AI Academy Changemakers 2026
          </p>

        </footer>

      </main>

      <BottomNav />

    </div>
  );
}
