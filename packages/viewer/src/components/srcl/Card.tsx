import styles from "./Card.module.css";
import * as React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  title?: string;
  mode?: "left" | "right";
}

const Card: React.FC<CardProps> = ({ children, mode, title, style, ...rest }) => {
  let titleElement = (
    <header className={styles.action}>
      <div className={styles.left} aria-hidden="true" />
      {title ? <h2 className={styles.title}>{title}</h2> : null}
      <div className={styles.right} aria-hidden="true" />
    </header>
  );

  if (mode === "left") {
    titleElement = (
      <header className={styles.action}>
        <div className={styles.leftCorner} aria-hidden="true" />
        <h2 className={styles.title}>{title}</h2>
        <div className={styles.right} aria-hidden="true" />
      </header>
    );
  }

  if (mode === "right") {
    titleElement = (
      <header className={styles.action}>
        <div className={styles.left} aria-hidden="true" />
        <h2 className={styles.title}>{title}</h2>
        <div className={styles.rightCorner} aria-hidden="true" />
      </header>
    );
  }

  return (
    <article className={styles.card} style={style} {...rest}>
      {titleElement}
      <section className={styles.children}>{children}</section>
    </article>
  );
};

export default Card;
