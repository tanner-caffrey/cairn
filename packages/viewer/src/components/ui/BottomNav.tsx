"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./BottomNav.module.css";

const tabs = [
  { href: "/", label: "Trail", icon: "◇" },
  { href: "/journal", label: "Journal", icon: "◈" },
  { href: "/plant", label: "Raise", icon: "+" },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <>
      <div className={styles.spacer} />
      <nav className={styles.nav}>
        {tabs.map((tab) => {
          const isActive =
            tab.href === "/"
              ? pathname === "/"
              : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`${styles.tab}${isActive ? ` ${styles.active}` : ""}`}
            >
              <span className={styles.icon}>{tab.icon}</span>
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
