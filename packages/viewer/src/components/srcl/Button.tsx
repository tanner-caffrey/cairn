"use client";

import styles from "./Button.module.css";
import * as React from "react";
import { classNames } from "@/lib/srcl/utilities";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  theme?: "PRIMARY" | "SECONDARY";
  isDisabled?: boolean;
  children?: React.ReactNode;
}

const Button: React.FC<ButtonProps> = ({
  theme = "PRIMARY",
  isDisabled,
  children,
  className,
  ...rest
}) => {
  let themeClass = theme === "SECONDARY" ? styles.secondary : styles.primary;

  if (isDisabled) {
    return (
      <div className={classNames(styles.root, styles.disabled, className)}>
        {children}
      </div>
    );
  }

  return (
    <button
      className={classNames(styles.root, themeClass, className)}
      role="button"
      tabIndex={0}
      disabled={isDisabled}
      {...rest}
    >
      {children}
    </button>
  );
};

export default Button;
