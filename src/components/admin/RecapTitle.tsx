"use client";

import { useState, useTransition } from "react";
import { renameRecap } from "@/app/admin/actions";

export function RecapTitle({ id, title }: { id: string; title: string }) {
  const [value, setValue] = useState(title);
  const [pending, start] = useTransition();
  return (
    <input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => value !== title && start(() => renameRecap(id, value))}
      className="bg-transparent text-2xl font-bold outline-none"
      aria-busy={pending}
    />
  );
}
