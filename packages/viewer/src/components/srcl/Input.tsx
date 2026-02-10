"use client";

import * as React from "react";
import styles from "./Input.module.css";
import { classNames, findNextFocusable } from "@/lib/srcl/utilities";

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  isBlink?: boolean;
};

function Input({
  isBlink = true,
  label,
  placeholder,
  onChange,
  type,
  id,
  ...rest
}: InputProps) {
  const generatedId = React.useId();
  const inputId = id || generatedId;
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [text, setText] = React.useState<string>(
    rest.defaultValue?.toString() || rest.value?.toString() || ""
  );
  const [isFocused, setIsFocused] = React.useState<boolean>(false);
  const [selectionStart, setSelectionStart] = React.useState<number>(text.length);

  React.useEffect(() => {
    if (rest.value !== undefined) {
      const val = rest.value.toString();
      setText(val);
      setSelectionStart(val.length);
    }
  }, [rest.value]);

  const onHandleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setText(value);
    if (onChange) onChange(e);
    setSelectionStart(e.target.selectionStart ?? value.length);
  };

  const onHandleFocus = () => {
    setIsFocused(true);
  };

  const onHandleBlur = () => setIsFocused(false);

  const onHandleSelect = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget as HTMLInputElement;
    setSelectionStart(inputEl.selectionStart ?? text.length);
  };

  const onHandleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget as HTMLInputElement;
    inputEl.focus();
    setSelectionStart(inputEl.selectionStart ?? text.length);
  };

  const onHandleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const previousFocusable = findNextFocusable(document.activeElement, "previous");
      previousFocusable?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const nextFocusable = findNextFocusable(document.activeElement, "next");
      nextFocusable?.focus();
    }
  };

  const isPlaceholderVisible = !text && placeholder;
  const containerClasses = classNames(styles.root, isFocused && styles.focused);
  const maskText = (t: string) => (type === "password" ? "•".repeat(t.length) : t);

  const beforeCaretText = isPlaceholderVisible
    ? placeholder ?? ""
    : maskText(text.substring(0, selectionStart));
  const afterCaretText = isPlaceholderVisible
    ? ""
    : maskText(text.substring(selectionStart));

  return (
    <div className={containerClasses}>
      {label && (
        <label htmlFor={inputId} className={styles.label}>
          {label}
        </label>
      )}
      <div className={styles.inputContainer}>
        <div
          className={classNames(
            styles.displayed,
            isPlaceholderVisible && styles.placeholder
          )}
        >
          {isFocused && isPlaceholderVisible && (
            <span className={classNames(styles.block, isBlink && styles.blink)} />
          )}
          {beforeCaretText}
          {isFocused && !isPlaceholderVisible && (
            <span className={classNames(styles.block, isBlink && styles.blink)} />
          )}
          {!isPlaceholderVisible && afterCaretText}
        </div>
        <input
          id={inputId}
          ref={inputRef}
          className={styles.hidden}
          value={text}
          aria-placeholder={placeholder}
          type={type}
          onFocus={onHandleFocus}
          onBlur={onHandleBlur}
          onChange={onHandleChange}
          onSelect={onHandleSelect}
          onClick={onHandleClick}
          onKeyDown={onHandleKeyDown}
          {...rest}
        />
      </div>
    </div>
  );
}

export default Input;
