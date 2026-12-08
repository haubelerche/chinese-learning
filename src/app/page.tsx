"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/client/api";
import { ErrorBox, Loading } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api("profile")
      .then((r) => router.replace(r.profile ? "/today" : "/onboarding"))
      .catch((e) => setErr(e.message));
  }, [router]);
  return <main className="mx-auto max-w-xl px-4 py-16">{err ? <ErrorBox message={err} /> : <Loading />}</main>;
}
