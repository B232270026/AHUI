"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, X, AlertTriangle, Clock, RefreshCw } from "lucide-react";
import api from "@/lib/api";
import styles from "./navigation.module.css";

export interface Reminder {
  product_id: string;
  product_name: string;
  message: string;
  priority: string;
  status?: string;
}

interface Props {
  openRequest?: number;
  onRemindersChange?: (reminders: Reminder[]) => void;
  className?: string;
}

export default function InAppReminders(props: Props) {
  const pathname = usePathname();

  return <InAppRemindersContent key={pathname} {...props} />;
}

function InAppRemindersContent({ openRequest, onRemindersChange, className }: Props) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const requestId = useRef(0);
  const identity = useRef("");
  const controller = useRef<AbortController | null>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastOpenRequest = useRef(openRequest);

  const refresh = useCallback(async () => {
    const token = localStorage.getItem("access_token");
    const householdId = localStorage.getItem("household_id");
    const currentIdentity = token && householdId ? JSON.stringify([token, householdId]) : "";
    if (identity.current !== currentIdentity) {
      const hadIdentity = Boolean(identity.current);
      identity.current = currentIdentity;
      setReminders([]);
      if (hadIdentity) onRemindersChange?.([]);
      setReady(false);
      setError(false);
    }
    const id = ++requestId.current;
    controller.current?.abort();
    if (!currentIdentity || !householdId) {
      setLoading(false);
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    const isCurrent = () => id === requestId.current && !abort.signal.aborted &&
      token === localStorage.getItem("access_token") &&
      householdId === localStorage.getItem("household_id");
    try {
      const response = await api.get<{ reminders: Reminder[] }>("/reminders", {
        params: { household_id: householdId },
        signal: abort.signal,
      });
      if (!Array.isArray(response.data.reminders)) throw new Error("Invalid reminders");
      if (!isCurrent()) return;
      setReminders(response.data.reminders);
      onRemindersChange?.(response.data.reminders);
      setReady(true);
      setError(false);
    } catch {
      if (isCurrent()) setError(true);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [onRemindersChange]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void refresh();
    });
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const interval = window.setInterval(refreshVisible, 30000);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener("storage", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("storage", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
      active = false;
      controller.current?.abort();
    };
  }, [refresh]);

  useEffect(() => {
    if (openRequest !== lastOpenRequest.current) {
      lastOpenRequest.current = openRequest;
      setOpen(true);
      void refresh();
    }
  }, [openRequest, refresh]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open]);

  const count = reminders.length;
  const close = () => {
    setOpen(false);
    bellRef.current?.focus();
  };

  return (
    <>
      <button
        ref={bellRef}
        type="button"
        aria-expanded={open}
        aria-label={ready ? `Сануулга: ${count} идэвхтэй` : "Сануулга"}
        onClick={() => {
          if (open) close();
          else {
            setOpen(true);
            void refresh();
          }
        }}
        className={`${styles.tab} ${className ?? ""} ${open ? styles.active : ""}`}
      >
        <span className={styles.tabIcon}>
          <Bell size={21} strokeWidth={open ? 2.5 : 1.8} />
          {ready && count > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
        <span className={styles.tabLabel}>Сануулга</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#242138]/40 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button type="button" tabIndex={-1} aria-label="Сануулгыг хаах" onClick={close} className="absolute inset-0" />
          <section role="dialog" aria-label="Идэвхтэй сануулга" className="relative w-full max-w-lg rounded-3xl bg-white p-5 shadow-xl max-h-[80dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-[#eee9ff] p-3 text-[#292542]"><Bell size={23} /></div>
                <div>
                  <h2 className="font-bold text-lg text-[#292542]">Сануулга</h2>
                  <p className="text-xs text-gray-500">{ready ? `${count} идэвхтэй сануулга` : "Өрхийн бүтээгдэхүүний нөөц"}</p>
                </div>
              </div>
              <button ref={closeRef} type="button" aria-label="Хаах" onClick={close} className="p-2 rounded-full bg-gray-100"><X size={20} /></button>
            </div>
            <div aria-live="polite">
              {error && (
                <div className="bg-amber-50 text-amber-800 rounded-xl p-3 text-sm mb-3">
                  Мэдээлэл шинэчилж чадсангүй. {ready ? "Сүүлд татсан сануулгыг харуулж байна." : ""}
                  <button type="button" onClick={() => void refresh()} className="flex items-center gap-2 mt-2 font-semibold"><RefreshCw size={15} /> Дахин оролдох</button>
                </div>
              )}
              {loading && !ready && <p className="text-sm text-gray-500 py-6 text-center">Сануулга ачаалж байна...</p>}
              {ready && !error && count === 0 && (
                <div className="rounded-2xl bg-[#f5f2fc] py-8 px-4 text-center">
                  <Bell className="mx-auto mb-3 text-[#292542]" size={26} />
                  <p className="font-semibold">Одоогоор идэвхтэй сануулга байхгүй.</p>
                  <p className="text-xs text-gray-500 mt-2">Бүтээгдэхүүний үлдэгдлээ тогтмол шинэчлээрэй.</p>
                </div>
              )}
              <ul className="space-y-2">
                {reminders.map((reminder) => {
                  const urgent = reminder.priority === "high";
                  const Icon = urgent ? AlertTriangle : Clock;
                  return (
                    <li key={reminder.product_id} className="flex gap-3 items-start rounded-2xl border border-gray-100 p-3">
                      <div className={`shrink-0 rounded-xl p-2 ${urgent ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700"}`}><Icon size={20} /></div>
                      <div className="min-w-0">
                        <p className="font-semibold break-words text-[#292542]">{reminder.product_name}</p>
                        <p className="text-sm text-gray-600 mt-1 break-words">{reminder.message}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Link href="/inventory" onClick={close} className="mt-4 block w-full rounded-2xl bg-[#292542] px-4 py-3 text-center text-white font-semibold">Нөөцөө шалгах</Link>
          </section>
        </div>
      )}
    </>
  );
}
