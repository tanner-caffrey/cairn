import Link from "next/link";
import { getSession } from "@/lib/session";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import styles from "./page.module.css";

export default async function TrailPage() {
  const session = await getSession();

  return (
    <div className="page">
      <NavBar
        showNav={!!session}
        right={
          session ? (
            <form action="/api/auth/logout" method="POST">
              <Button variant="ghost" type="submit">
                Sign out
              </Button>
            </form>
          ) : (
            <Link href="/login">
              <Button variant="secondary">Sign in</Button>
            </Link>
          )
        }
      />

      <main className="page-content">
        <div className={styles.hero}>
          <h1 className={styles.title}>Cairn</h1>
          <p className={styles.subtitle}>
            Digital shrines, memorials, and landmarks on the decentralized web.
          </p>
          <p className={styles.description}>
            Plant cairns that others can visit and leave tokens at. Carry
            blessings from the places you&apos;ve been. Your visits, your
            tokens, your repo &mdash; nobody can erase your memory of visiting.
          </p>

          <div className={styles.actions}>
            {session ? (
              <Link href="/plant">
                <Button>Plant a cairn</Button>
              </Link>
            ) : (
              <Link href="/login">
                <Button>Get started</Button>
              </Link>
            )}
            <Link href="/about">
              <Button variant="secondary">Learn more</Button>
            </Link>
          </div>
        </div>

        <div className={styles.concepts}>
          <div className={styles.concept}>
            <span className={styles.conceptIcon}>◇</span>
            <h3>Visit</h3>
            <p>
              The deliberate &ldquo;I was here&rdquo; action. A record in your
              own ATProto repo.
            </p>
          </div>
          <div className={styles.concept}>
            <span className={styles.conceptIcon}>◈</span>
            <h3>Token</h3>
            <p>
              Words, an image, a link, or a symbolic stone &mdash; what you
              leave behind at a cairn.
            </p>
          </div>
          <div className={styles.concept}>
            <span className={styles.conceptIcon}>✦</span>
            <h3>Blessing</h3>
            <p>
              What a cairn gives you. Carried as a singleton &mdash; only one
              at a time.
            </p>
          </div>
        </div>
      </main>

      {session && <BottomNav />}

      <footer className={styles.footer}>
        Built on ATProto &middot;{" "}
        <Link href="/about">About</Link>
      </footer>
    </div>
  );
}
