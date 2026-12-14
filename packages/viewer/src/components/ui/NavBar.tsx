"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./NavBar.module.css";

const navLinks = [
  { href: "/", label: "Trail" },
  { href: "/journal", label: "Journal" },
  { href: "/plant", label: "Raise" },
] as const;

interface NavBarProps {
  right?: React.ReactNode;
  showNav?: boolean;
}

export function NavBar({ right, showNav }: NavBarProps) {
  const pathname = usePathname();

  return (
    <nav className={styles.nav}>
      <div className={styles.left}>
        <Link href="/" className={styles.wordmark}>
          Cairn
        </Link>
        {showNav && (
          <div className={styles.navLinks}>
            {navLinks.map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`${styles.navLink}${isActive ? ` ${styles.navLinkActive}` : ""}`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>
        )}
      </div>
      {right && <div className={styles.right}>{right}</div>}
    </nav>
  );
}
