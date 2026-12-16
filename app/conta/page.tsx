"use client";

import Link from "next/link";
import { accountStore } from "@/lib/app-api";
import { AccountGate } from "../account-gate";
import { KeysForm } from "../keys-form";
import { LeaveButton } from "../leave-button";

export default function AccountPage() {
  return (
    <AccountGate>
      <Account />
    </AccountGate>
  );
}

function Account() {
  const account = accountStore.use();

  return (
    <main>
      <nav className="top">
        <Link className="button ghost" href="/">
          Voltar à música
        </Link>
      </nav>
      <h1 className="brand">Minha conta</h1>
      {account?.userId ? (
        <>
          <p className="muted">
            Você entrou como <strong>{account.email}</strong>
          </p>
          <LeaveButton />
          <KeysForm account={account} />
        </>
      ) : (
        <p className="muted">O app está rodando sem banco. As chaves ficam no arquivo .env.local.</p>
      )}
    </main>
  );
}
