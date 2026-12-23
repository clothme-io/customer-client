import { NextResponse } from "next/server";
import { customerFetch, CustomerApiError } from "../../../(webclient)/lib/api";
import { clearSession } from "../../../(webclient)/lib/session";

export async function POST(request: Request) {
  const fail = (message: string, status = 400) =>
    NextResponse.json({ message }, { status });
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return fail("Expected JSON.", 415);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return fail("Invalid request.");
  const reset = "token" in data || "newPassword" in data;
  const { token, newPassword, email } = data;
  if (reset) {
    if (typeof token !== "string" || !/^[\w-]{43}$/.test(token))
      return fail("Request a new reset link.");
    if (
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128
    )
      return fail("Use 8 to 128 characters.");
  } else if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim()))
    return fail("Enter a valid email.");
  try {
    await customerFetch(
      reset ? "/v1/auth/password/reset" : "/v1/auth/password/forgot",
      {
        method: "POST",
        body: reset ? { token, newPassword } : { email: email.trim() },
      },
    );
    if (reset) await clearSession();
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof CustomerApiError) {
      if (err.status === 429)
        return fail("Too many attempts. Please try again later.", 429);
      if (!reset && err.status === 404)
        return new Response(null, { status: 204 });
      if (reset && [400, 401, 404, 410].includes(err.status))
        return fail("This link is invalid or expired. Request a new link.");
    }
    return fail("Unable to process your request. Please try again later.", 503);
  }
}
