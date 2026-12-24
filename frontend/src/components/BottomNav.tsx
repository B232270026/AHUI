"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { House, Package, ScanLine, ShoppingCart, Wallet, UserRound } from "lucide-react";
import styles from "./navigation.module.css";
import InAppReminders, { type Reminder } from "@/components/InAppReminders";

const menus = [
  { icon: House, label: "Нүүр", href: "/dashboard" },
  { icon: Package, label: "Нөөц", href: "/inventory" },
  { icon: ScanLine, label: "Баримт", href: "/receipt" },
  { icon: ShoppingCart, label: "Жагсаалт", href: "/shopping" },
  { icon: Wallet, label: "Төсөв", href: "/budget" },
];

interface Props {
  openRemindersRequest?: number;
  onRemindersChange?: (reminders: Reminder[]) => void;
}

export default function BottomNav({ openRemindersRequest, onRemindersChange }: Props = {}) {
  const pathname = usePathname();

  return (
    <>
    <header className={styles.topBar}>
      <Link href="/dashboard" className={styles.topBrand} aria-label="AHUI — нүүр хуудас">
        <Image src="/logo.png" alt="" width={38} height={38} className={styles.topBrandLogo} />
        <span className={styles.topBrandCopy}>
          <span className={styles.topWordmark}><span>A</span>HU<span>I</span></span>
          <span className={styles.topBrandTag}>AI ӨРХИЙН ТУСЛАХ</span>
        </span>
      </Link>
      <div className={styles.topActions} aria-label="Профайл ба мэдэгдэл">
        <Link href="/settings" className={styles.topProfile} aria-label="Профайл">
          <UserRound size={20} strokeWidth={2} />
        </Link>
        <InAppReminders className={styles.topAction} openRequest={openRemindersRequest} onRemindersChange={onRemindersChange} />
      </div>
    </header>
    <nav className={styles.dock} aria-label="Үндсэн цэс">
      <div className={styles.dockInner}>
        <div className={styles.menu}>
        {menus.map((menu) => {
          const Icon = menu.icon;
          const active = pathname === menu.href;
          return (
            <Link
              key={menu.href}
              href={menu.href}
              aria-current={active ? "page" : undefined}
              className={`${styles.tab} ${active ? styles.active : ""} ${menu.href === "/receipt" ? styles.scanTab : ""}`}
            >
              <div className={styles.tabIcon}>
                <Icon size={21} strokeWidth={active ? 2.5 : 1.8} />
              </div>
              <span className={styles.tabLabel}>{menu.label}</span>
            </Link>
          );
        })}
        </div>
      </div>
    </nav>
    </>
  );
}
