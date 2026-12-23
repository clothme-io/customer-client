import { Suspense } from "react";
import { AccountForm } from "../account-form";
export const metadata = {
  title: "Create account",
  referrer: "no-referrer" as const,
};
export default function Page() {
  return (
    <Suspense fallback={null}>
      <AccountForm mode="register" />
    </Suspense>
  );
}
