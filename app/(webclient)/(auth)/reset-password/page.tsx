import { Suspense } from "react";
import { AccountForm } from "../account-form";
export const metadata = {
  title: "Reset password",
  referrer: "no-referrer" as const,
};
export default function Page() {
  return (
    <Suspense fallback={null}>
      <AccountForm mode="reset-password" />
    </Suspense>
  );
}
