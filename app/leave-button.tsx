"use client";

import { useState } from "react";
import { leave } from "@/lib/account";

export function LeaveButton() {
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button className="button ghost" onClick={() => leave().catch((e: Error) => setError(e.message))}>
        Sair da conta
      </button>
      {error && <p className="error">{error}</p>}
    </>
  );
}
