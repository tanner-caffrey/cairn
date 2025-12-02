"use client";

import * as React from "react";
import styles from "./TextArea.module.css";
import { classNames } from "@/lib/srcl/utilities";

type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
};

function TextArea({ label, id, className, ...rest }: TextAreaProps) {
  const generatedId = React.useId();
  const textareaId = id || generatedId;

  return (
    <div className={styles.root}>
      {label && (
        <label htmlFor={textareaId} className={styles.label}>
          {label}
        </label>
      )}
      <textarea
        id={textareaId}
        className={classNames(styles.textarea, className)}
        {...rest}
      />
    </div>
  );
}

export default TextArea;
