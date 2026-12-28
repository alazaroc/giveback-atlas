"use client";

import Form from "next/form";
import { useEffect, useRef, type ComponentProps } from "react";

const TYPING_DELAY_MS = 450;

type Field = HTMLInputElement | HTMLSelectElement;
const isField = (el: Element): el is Field => el instanceof HTMLInputElement || el instanceof HTMLSelectElement;

/**
 * A GET filter form that applies itself: a select applies at once, typing applies after a short pause,
 * Enter applies immediately. It navigates in place (no reload, no jump to the top) and leaves empty
 * fields out of the address.
 */
export function FilterForm({ children, ...props }: Omit<ComponentProps<typeof Form>, "scroll" | "replace" | "ref">) {
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <Form
      {...props}
      ref={form}
      scroll={false}
      replace
      onChange={(e) => {
        if (timer.current) clearTimeout(timer.current);
        const typing = e.target instanceof HTMLInputElement && e.target.type === "search";
        if (typing) timer.current = setTimeout(() => form.current?.requestSubmit(), TYPING_DELAY_MS);
        else form.current?.requestSubmit();
      }}
      onSubmit={(e) => {
        if (timer.current) clearTimeout(timer.current);
        // Disabled fields are not sent, so empty filters don't clutter the address.
        const empty = [...e.currentTarget.elements].filter(isField).filter((f) => f.name && f.value === "");
        empty.forEach((f) => (f.disabled = true));
        setTimeout(() => empty.forEach((f) => (f.disabled = false)), 0);
      }}
    >
      {children}
    </Form>
  );
}
