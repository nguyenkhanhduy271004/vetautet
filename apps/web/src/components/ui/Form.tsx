"use client";

import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type FormHTMLAttributes, type ReactNode } from "react";
import { useI18n } from "@/i18n/i18n-provider";
import type { MessageKey } from "@/i18n/translate";
import { Label } from "./Label";

type Errors = Record<string, MessageKey>;
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const FormErrors = createContext<Errors>({});

/** The error shown for the control with this id, if any. */
export function useFieldError(id: string | undefined): MessageKey | undefined {
  const errors = useContext(FormErrors);
  return id ? errors[id] : undefined;
}

export const fieldErrorId = (id: string) => `${id}-error`;

function errorOf(control: Control): MessageKey | null {
  if (!control.willValidate) return null;
  // The browser accepts a value of only spaces.
  if (control.required && !control.value.trim() && !control.validity.badInput) {
    return control instanceof HTMLSelectElement ? "common.validation.select" : "common.validation.required";
  }
  if (control.validity.valid) return null;
  return control.type === "email" ? "common.validation.email" : "common.validation.invalid";
}

const controlsOf = (form: HTMLFormElement) =>
  [...form.elements].filter((el): el is Control => Boolean(el.id) && "willValidate" in el);

interface FormProps extends Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit" | "noValidate"> {
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

/**
 * A form that checks the usual attributes (`required`, `type="email"`, `min`…) itself and shows what is wrong under
 * each control instead of in the browser's popup. Controls need an `id`. `onSubmit` runs only when all are valid.
 */
export function Form({ onSubmit, children, ...props }: FormProps) {
  const ref = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});

  // Runs after every render, because only then does the DOM hold the new values.
  // An error goes away as soon as its control is right, also when the value was changed by code (e.g. swapping stations).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  useEffect(() => {
    const shown = Object.keys(errors);
    if (shown.length === 0 || !ref.current) return;
    const wrong = new Set(controlsOf(ref.current).filter(errorOf).map((c) => c.id));
    if (shown.every((id) => wrong.has(id))) return;
    // Ends by itself: errors are only ever removed here.
    setErrors(Object.fromEntries(Object.entries(errors).filter(([id]) => wrong.has(id))));
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found: Errors = {};
    let first: Control | undefined;
    for (const control of controlsOf(e.currentTarget)) {
      const error = errorOf(control);
      if (!error) continue;
      found[control.id] = error;
      first ??= control;
    }
    setErrors(found);
    if (first) first.focus();
    else onSubmit(e);
  };

  return (
    <form ref={ref} noValidate onSubmit={handleSubmit} {...props}>
      <FormErrors.Provider value={errors}>{children}</FormErrors.Provider>
    </form>
  );
}

export function FieldError({ id }: { id: string }) {
  const { t } = useI18n();
  const error = useFieldError(id);
  return error ? (
    <p id={fieldErrorId(id)} role="alert" className="mt-1.5 text-sm text-danger">
      {t(error)}
    </p>
  ) : null;
}

/** Label, control and error of one field. `id` is the id of the control inside. */
export function Field({
  id,
  label,
  required,
  className,
  children,
}: {
  id: string;
  label: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id} required={required}>
        {label}
      </Label>
      {children}
      <FieldError id={id} />
    </div>
  );
}
