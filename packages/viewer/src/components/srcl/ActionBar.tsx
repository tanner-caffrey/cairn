import * as React from "react";
import styles from "./ActionBar.module.css";

interface ActionBarProps {
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}

function ActionBar({ title, subtitle, left, right }: ActionBarProps) {
  return (
    <header className={styles.root}>
      <div className={styles.left}>
        {left}
        {(title || subtitle) && (
          <div>
            {title && <h1 className={styles.title}>{title}</h1>}
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
          </div>
        )}
      </div>
      {right && <div className={styles.right}>{right}</div>}
    </header>
  );
}

export default ActionBar;
