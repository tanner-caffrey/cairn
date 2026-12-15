"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./NavBar.module.css";

const navLinks = [
  { href: "/", label: "Trail" },
  { href: "/journal", label: "Journal" },
  { href: "/raise", label: "Raise" },
] as const;

export interface NavBarProps {
  right?: React.ReactNode;
  showNav?: boolean;
  /** Inherit --cairn-bg, --cairn-text, and --cairn-accent on themed cairn pages */
  adaptive?: boolean;
}

export function NavBar({ right, showNav, adaptive = false }: NavBarProps) {
  const pathname = usePathname();

  return (
    <nav className={`${styles.nav}${adaptive ? ` ${styles.adaptive}` : ""}`}>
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
