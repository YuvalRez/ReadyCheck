"use client";

import { useId, type TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
  hint?: string;
};

export function Textarea({
  label,
  error,
  hint,
  id,
  className,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const descriptionId = `${textareaId}-description`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label
          htmlFor={textareaId}
          className="block text-xs font-medium uppercase tracking-wider text-muted"
        >
          {label}
        </label>
      ) : null}

      <textarea
        id={textareaId}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? descriptionId : undefined}
        className={cn(
          "w-full resize-y rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground",
          "placeholder:text-muted/60",
          "transition-colors focus:border-primary/70 focus:outline-none",
          error && "border-danger/60 focus:border-danger",
          className,
        )}
        {...props}
      />

      {error ? (
        <p id={descriptionId} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={descriptionId} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
